import { orderError } from './orders.js';

const DAY = 86400000;
export function manilaDay(now = new Date()) {
    return new Date(now.getTime() + 8 * 3600000).toISOString().slice(0, 10);
}
export function reportRange(from, to, now = new Date()) {
    const today = manilaDay(now);
    from = from === undefined ? today : from;
    to = to === undefined ? today : to;
    function parse(value) {
        if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw orderError(400, 'Use YYYY-MM-DD dates.');
        const stamp = Date.parse(value + 'T00:00:00Z');
        if (!Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0,10) !== value || value < '2000-01-01' || value > today) throw orderError(400, 'Invalid or future report date.');
        return stamp;
    }
    const start = parse(from), end = parse(to);
    if (end < start || end - start > 30 * DAY) throw orderError(400, 'Select an inclusive range of 1 to 31 days.');
    const utc = stamp => new Date(stamp - 8*3600000).toISOString().slice(0,19).replace('T',' ');
    return {from,to,start:utc(start),end:utc(end+DAY),days:Array.from({length:(end-start)/DAY+1},(_,i)=>new Date(start+i*DAY).toISOString().slice(0,10))};
}
export async function salesReport(db, from, to, now) {
    const range=reportRange(from,to,now);
    const args=[range.start,range.end];
    const payments=await db.all(`SELECT date(paid_at,'+8 hours') AS day, COUNT(*) AS paid_orders, SUM(amount) AS sales FROM payments WHERE status='paid' AND paid_at>=? AND paid_at<? GROUP BY day`,args);
    const orders=await db.all(`SELECT date(created_at,'+8 hours') AS day, COUNT(*) AS orders, SUM(total) AS booked FROM orders WHERE created_at>=? AND created_at<? GROUP BY day`,args);
    const services=await db.all(`SELECT s.name AS service, COUNT(o.id) AS orders FROM service_rates s LEFT JOIN orders o ON o.service_id=s.id AND o.created_at>=? AND o.created_at<? GROUP BY s.id,s.name ORDER BY orders DESC,s.name`,args);
    const states=await db.all(`SELECT status, COUNT(*) AS count FROM payments WHERE created_at>=? AND created_at<? GROUP BY status ORDER BY status`,args);
    const daily=range.days.map(day=>({day,paid_orders:0,sales:0,orders:0,booked:0,...payments.find(p=>p.day===day),...orders.find(o=>o.day===day)}));
    const totals=daily.reduce((t,d)=>({sales:t.sales+d.sales,paid_orders:t.paid_orders+d.paid_orders,orders:t.orders+d.orders,booked:t.booked+d.booked}),{sales:0,paid_orders:0,orders:0,booked:0});
    return {from:range.from,to:range.to,timezone:'Asia/Manila',simulated:true,daily,totals,services,payment_attempts:states};
}
export async function unclaimedReport(db) {
    const rows=await db.all(`SELECT o.claim_code,s.name AS service,o.status,o.created_at,o.updated_at,u.full_name AS customer_name FROM orders o JOIN service_rates s ON s.id=o.service_id JOIN users u ON u.id=o.customer_id WHERE o.status!='claimed' ORDER BY CASE WHEN o.status='ready' THEN 0 ELSE 1 END,o.created_at,o.id`);
    const counts={received:0,washing:0,ready:0};
    for(const row of rows) counts[row.status]++;
    return {timezone:'Asia/Manila',counts,total:rows.length,rows};
}
// Protect spreadsheet users from formula execution when exporting names.
export function csvCell(value) {
    let text=String(value??'');
    if (/^[\s\uFEFF]*[=+\-@]/.test(text)||/^[\t\r\n]/.test(text)) text="'"+text;
    return '"'+text.replace(/"/g,'""')+'"';
}
export function toCsv(rows) { return '\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n'; }
