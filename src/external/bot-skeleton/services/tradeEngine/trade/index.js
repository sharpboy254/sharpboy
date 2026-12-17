import { applyMiddleware, createStore } from 'redux';
import { thunk } from 'redux-thunk';
import { getLocalizedErrorMessage } from '@/constants/backend-error-messages';
import { createError } from '../../../utils/error';
import { observer as globalObserver } from '../../../utils/observer';
import { api_base } from '../../api/api-base';
import { checkBlocksForProposalRequest, doUntilDone } from '../utils/helpers';
import { expectInitArg } from '../utils/sanitize';
import { proposalsReady, start } from './state/actions';
import * as constants from './state/constants';
import rootReducer from './state/reducers';
import Balance from './Balance';
import OpenContract from './OpenContract';
import Proposal from './Proposal';
import Purchase from './Purchase';
import Sell from './Sell';
import Ticks from './Ticks';
import Total from './Total';

const watchBefore = store =>
    watchScope({
        store,
        stopScope: constants.DURING_PURCHASE,
        passScope: constants.BEFORE_PURCHASE,
        passFlag: 'proposalsReady',
    });

const watchDuring = store =>
    watchScope({
        store,
        stopScope: constants.STOP,
        passScope: constants.DURING_PURCHASE,
        passFlag: 'openContract',
    });

/* The watchScope function is called randomly and resets the prevTick
 * which leads to the same problem we try to solve. So prevTick is isolated
 */
let prevTick;
const watchScope = ({ store, stopScope, passScope, passFlag }) => {
    // in case watch is called after stop is fired
    if (store.getState().scope === stopScope) {
        return Promise.resolve(false);
    }
    return new Promise(resolve => {
        const unsubscribe = store.subscribe(() => {
            const newState = store.getState();

            if (newState.newTick === prevTick) return;
            prevTick = newState.newTick;

            if (newState.scope === passScope && newState[passFlag]) {
                unsubscribe();
                resolve(true);
            }

            if (newState.scope === stopScope) {
                unsubscribe();
                resolve(false);
            }
        });
    });
};

export default class TradeEngine extends Balance(Purchase(Sell(OpenContract(Proposal(Ticks(Total(class {}))))))) {
    constructor($scope) {
        super();
        this.observer = $scope.observer;
        this.$scope = $scope;
        this.observe();
        this.data = {
            contract: {},
            proposals: [],
        };
        this.subscription_id_for_accumulators = null;
        this.is_proposal_requested_for_accumulators = false;
        this.store = createStore(rootReducer, applyMiddleware(thunk));
        this.allowConcurrentTickTrades = false;
        this.concurrentTradeMode = false;
        this.concurrentTradingStopped = false;
        this.concurrentEvents = [];
        this.concurrentEventWaiters = [];
        this.openConcurrentContracts = new Map();
        this.concurrentContractWaiters = [];
        this.pendingConcurrentSettlements = 0;
        this.pendingConcurrentPurchases = 0;
        this.transaction_recovery_timeouts = new Map();
    }

    init(...args) {
        const [token, options] = expectInitArg(args);
        const { symbol } = options;

        this.initArgs = args;
        this.options = options;
        this.startPromise = this.loginAndGetBalance(token);

        if (!this.checkTicksPromiseExists()) this.watchTicks(symbol);
    }

    start(tradeOptions) {
        if (!this.options) {
            throw createError('NotInitialized', getLocalizedErrorMessage('NotInitialized'));
        }

        globalObserver.emit('bot.running');

        const validated_trade_options = this.validateTradeOptions(tradeOptions);

        this.tradeOptions = { ...validated_trade_options, symbol: this.options.symbol };
        this.concurrentTradeMode =
            this.allowConcurrentTickTrades &&
            !this.options.timeMachineEnabled &&
            this.tradeOptions.duration_unit === 't' &&
            Number(this.tradeOptions.duration) === 1 &&
            Array.isArray(this.options.contractTypes) &&
            this.options.contractTypes.length > 0 &&
            this.options.contractTypes.every(contractType => ['CALL', 'PUT'].includes(contractType));
        this.store.dispatch(start());
        this.checkLimits(validated_trade_options);

        this.makeDirectPurchaseDecision();
    }

    canUseConcurrentTrades() {
        return this.concurrentTradeMode;
    }

    publishConcurrentEvent(event) {
        const waiter = this.concurrentEventWaiters.shift();
        if (waiter && this.concurrentEvents.length === 0) {
            waiter(this.prepareConcurrentEvent(event));
            return;
        }
        this.concurrentEvents.push(event);
    }

    waitForConcurrentEvent() {
        if (this.concurrentEvents.length > 0) {
            return Promise.resolve(this.prepareConcurrentEvent(this.concurrentEvents.shift()));
        }
        return new Promise(resolve => this.concurrentEventWaiters.push(resolve));
    }

    prepareConcurrentEvent(event) {
        this.currentConcurrentEvent = event;
        if (event.type === 'tick') {
            return { type: event.type, sequence: event.sequence };
        }
        if (event.type === 'settlement') {
            return { type: event.type, contractId: event.contractId };
        }
        return { type: event.type };
    }

    beginConcurrentTick(event) {
        this.concurrentTickSnapshot =
            this.currentConcurrentEvent?.sequence === event.sequence ? this.currentConcurrentEvent.snapshot : null;
        this.currentConcurrentTickSequence = event.sequence;
    }

    endConcurrentTick() {
        this.concurrentTickSnapshot = null;
        this.currentConcurrentTickSequence = null;
        this.currentConcurrentEvent = null;
    }

    claimConcurrentTickPurchase() {
        if (this.currentConcurrentTickSequence == null || !this.isCurrentConcurrentTick()) return false;
        if (this.lastConcurrentPurchaseSequence === this.currentConcurrentTickSequence) return false;
        this.lastConcurrentPurchaseSequence = this.currentConcurrentTickSequence;
        return true;
    }

    isCurrentConcurrentTick(sequence = this.currentConcurrentTickSequence) {
        return sequence === this.latestTickSequence;
    }

    registerConcurrentContract(buy, contractType) {
        const contractId = String(buy.contract_id);
        this.openConcurrentContracts.set(contractId, {
            contract_id: buy.contract_id,
            contract_type: contractType,
            status: 'open',
        });
        this.contractId = buy.contract_id;
    }

    queueConcurrentSettlement(contract) {
        const contractId = String(contract.contract_id);
        const openContract = this.openConcurrentContracts.get(contractId);
        if (!openContract || openContract.settlementQueued) return false;

        this.openConcurrentContracts.set(contractId, {
            ...openContract,
            settlementQueued: true,
            contract,
        });
        this.pendingConcurrentSettlements++;
        this.publishConcurrentEvent({ type: 'settlement', contractId });
        return true;
    }

    setConcurrentSettlement(contractId) {
        const trackedContract = this.openConcurrentContracts.get(String(contractId))?.contract;
        if (!trackedContract) {
            throw new Error(`Missing settled contract ${contractId}`);
        }
        this.data.contract = trackedContract;
        this.currentSettlementContract = trackedContract;
        this.contractId = trackedContract.contract_id;
        this.setContractFlags(trackedContract);
    }

    finishConcurrentSettlement(contractId) {
        this.openConcurrentContracts.delete(String(contractId));
        this.pendingConcurrentSettlements = Math.max(0, this.pendingConcurrentSettlements - 1);
        this.currentSettlementContract = null;
        this.contractId = Array.from(this.openConcurrentContracts.values()).pop()?.contract_id ?? '';
        this.currentConcurrentEvent = null;
        this.resolveConcurrentContractWaiters();
    }

    resolveConcurrentContractWaiters() {
        if (
            this.openConcurrentContracts.size === 0 &&
            this.pendingConcurrentSettlements === 0 &&
            this.pendingConcurrentPurchases === 0
        ) {
            this.concurrentContractWaiters.splice(0).forEach(resolve => resolve());
        }
    }

    stopConcurrentTrading() {
        if (this.concurrentTradingStopped) return;
        this.concurrentTradingStopped = true;
        this.store.dispatch(proposalsReady());
        this.publishConcurrentEvent({ type: 'stop' });
    }

    shouldStopConcurrentTrading() {
        return this.concurrentTradingStopped;
    }

    shouldExitConcurrentLoop() {
        return (
            this.concurrentTradingStopped &&
            this.openConcurrentContracts.size === 0 &&
            this.pendingConcurrentSettlements === 0 &&
            this.pendingConcurrentPurchases === 0 &&
            this.concurrentEvents.length === 0
        );
    }

    waitForConcurrentContracts() {
        if (
            this.openConcurrentContracts.size === 0 &&
            this.pendingConcurrentSettlements === 0 &&
            this.pendingConcurrentPurchases === 0
        ) {
            return Promise.resolve();
        }
        return new Promise(resolve => this.concurrentContractWaiters.push(resolve));
    }

    loginAndGetBalance(token) {
        if (this.token === token) {
            return Promise.resolve();
        }
        // for strategies using total runs, GetTotalRuns function is trying to get loginid and it gets called before Proposals calls.
        // the below required loginid to be set in Proposal calls where loginAndGetBalance gets resolved.
        // Earlier this used to happen as soon as we get ticks_history response and by the time GetTotalRuns gets called we have required info.
        this.accountInfo = api_base.account_info;
        this.token = api_base.token;
        return new Promise(resolve => {
            // Try to recover from a situation where API doesn't give us a correct response on
            // "proposal_open_contract" which would make the bot run forever. When there's a "sell"
            // event, wait a couple seconds for the API to give us the correct "proposal_open_contract"
            // response, if there's none after x seconds. Send an explicit request, which _should_
            // solve the issue. This is a backup!
            const subscription = api_base.api.onMessage().subscribe(({ data }) => {
                if (data.msg_type === 'transaction' && data.transaction.action === 'sell') {
                    const transactionContractId = data.transaction.contract_id;
                    const timeout = setTimeout(() => {
                        const contract = this.concurrentTradeMode
                            ? this.openConcurrentContracts.get(String(transactionContractId))
                            : this.data.contract;
                        const is_same_contract = this.concurrentTradeMode
                            ? Boolean(contract)
                            : contract.contract_id === transactionContractId;
                        if (is_same_contract && contract.status === 'open') {
                            doUntilDone(
                                () =>
                                    api_base.api.send({
                                        proposal_open_contract: 1,
                                        contract_id: transactionContractId,
                                    }),
                                ['PriceMoved']
                            );
                        }
                        this.transaction_recovery_timeouts.delete(String(transactionContractId));
                    }, 1500);

                    if (this.concurrentTradeMode) {
                        this.transaction_recovery_timeouts.set(String(transactionContractId), timeout);
                    } else {
                        this.transaction_recovery_timeout = timeout;
                    }
                }
                resolve();
            });
            api_base.pushSubscription(subscription);
        });
    }

    observe() {
        this.observeOpenContract();
        this.observeBalance();
        this.observeProposals();
    }

    watch(watchName) {
        if (watchName === 'before') {
            return watchBefore(this.store);
        }
        return watchDuring(this.store);
    }

    makeDirectPurchaseDecision() {
        const { has_payout_block, is_basis_payout } = checkBlocksForProposalRequest();
        this.is_proposal_subscription_required = has_payout_block || is_basis_payout;

        if (this.is_proposal_subscription_required) {
            this.makeProposals({ ...this.options, ...this.tradeOptions });
            this.checkProposalReady();
        } else {
            this.store.dispatch(proposalsReady());
        }
    }
}
