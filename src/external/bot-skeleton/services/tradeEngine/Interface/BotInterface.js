import { observer as globalObserver } from '../../../utils/observer';
import { createDetails } from '../utils/helpers';

const getBotInterface = tradeEngine => {
    const getDetail = i => createDetails(tradeEngine.currentSettlementContract || tradeEngine.data.contract)[i];

    return {
        init: (...args) => tradeEngine.init(...args),
        start: (...args) => tradeEngine.start(...args),
        stop: (...args) => tradeEngine.stop(...args),
        purchase: contract_type => tradeEngine.purchase(contract_type),
        getAskPrice: contract_type => Number(getProposal(contract_type, tradeEngine).ask_price),
        getPayout: contract_type => Number(getProposal(contract_type, tradeEngine).payout),
        getPurchaseReference: () => tradeEngine.getPurchaseReference(),
        isSellAvailable: () => tradeEngine.isSellAtMarketAvailable(),
        sellAtMarket: () => tradeEngine.sellAtMarket(),
        getSellPrice: () => getSellPrice(tradeEngine),
        isResult: result => getDetail(10) === result,
        isTradeAgain: result => globalObserver.emit('bot.trade_again', result),
        readDetails: i => getDetail(i - 1),
        canUseConcurrentTrades: () => tradeEngine.canUseConcurrentTrades(),
        waitForConcurrentEvent: () => tradeEngine.waitForConcurrentEvent(),
        beginConcurrentTick: event => tradeEngine.beginConcurrentTick(event),
        endConcurrentTick: () => tradeEngine.endConcurrentTick(),
        shouldStopConcurrentTrading: () => tradeEngine.shouldStopConcurrentTrading(),
        shouldExitConcurrentLoop: () => tradeEngine.shouldExitConcurrentLoop(),
        stopConcurrentTrading: () => tradeEngine.stopConcurrentTrading(),
        setConcurrentSettlement: contractId => tradeEngine.setConcurrentSettlement(contractId),
        finishConcurrentSettlement: contractId => tradeEngine.finishConcurrentSettlement(contractId),
    };
};

const getProposal = (contract_type, tradeEngine) => {
    return tradeEngine.data.proposals.find(
        proposal =>
            proposal.contract_type === contract_type &&
            proposal.purchase_reference === tradeEngine.getPurchaseReference()
    );
};

const getSellPrice = tradeEngine => {
    return tradeEngine.getSellPrice();
};

export default getBotInterface;
