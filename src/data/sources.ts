export const SOURCE_DATE = '2026-12-08';

export interface AuctionSession {
  id: string;
  name: string;
  date: string;
  platform: '麦稀奇';
  deposit: number;
  lots: number;
  sales: number;
  orders: number;
  sold: number;
  unsold: number;
  views: number;
  viewers: number;
  minutes: number;
  averageSeconds: number;
  depositPayments: number;
  depositClients: number;
  bidders: number;
  bids: number;
  sharers: number;
  shareVisits: number;
  commissionOrders: number;
  commission: number;
  source: string;
  verification: '演示数据';
}

export const sessions: AuctionSession[] = [
  { id: 'demo-auction-1', name: '第一场', date: '2026-10-10 18:00', platform: '麦稀奇',
    deposit: 30, lots: 3, sales: 608, orders: 2, sold: 3, unsold: 0, views: 230, viewers: 63,
    minutes: 12, averageSeconds: 240, depositPayments: 9, depositClients: 6, bidders: 12, bids: 32,
    sharers: 2, shareVisits: 6, commissionOrders: 0, commission: 0, source: '第一场演示统计', verification: '演示数据' },
  { id: 'demo-auction-2', name: '第二场', date: '2026-11-14 18:00', platform: '麦稀奇',
    deposit: 30, lots: 4, sales: 1269.50, orders: 2, sold: 4, unsold: 0, views: 350, viewers: 80,
    minutes: 15, averageSeconds: 225, depositPayments: 11, depositClients: 8, bidders: 18, bids: 53,
    sharers: 5, shareVisits: 15, commissionOrders: 0, commission: 0, source: '第二场演示统计', verification: '演示数据' },
];

export function sessionMetrics(session: AuctionSession) {
  const ratio = (a: number, b: number) => b > 0 ? a / b : 0;
  return {
    sellThrough: ratio(session.sold, session.lots), averageLot: ratio(session.sales, session.sold),
    averageOrder: ratio(session.sales, session.orders), bidsPerBidder: ratio(session.bids, session.bidders),
    bidsPerLot: ratio(session.bids, session.lots), bidderRate: ratio(session.bidders, session.viewers),
    viewersPerBidder: ratio(session.viewers, session.bidders),
  };
}

export const sourceArchive = { extractedOn: SOURCE_DATE, synthetic: true, sessions };
