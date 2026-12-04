import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { salesReport, unclaimedReport, toCsv } from '../services/reports.js';
export function createReportRouter(db) {
    const r=Router();
    r.use((req,res,next)=>{res.set('Cache-Control','no-store');next();});
    r.use(requireAuth(db));
    r.get('/sales',requireRole('owner'),async(req,res)=>res.json(await salesReport(db,req.query.from,req.query.to)));
    r.get('/unclaimed',requireRole('owner','staff'),async(req,res)=>res.json(await unclaimedReport(db)));
    r.get('/sales.csv',requireRole('owner'),async(req,res)=>{
        const data=await salesReport(db,req.query.from,req.query.to);
        res.attachment('laundrytrack-sales-'+data.from+'-'+data.to+'.csv').type('text/csv').send(toCsv([['Date (Asia/Manila)','Orders received','Booked amount PHP','Paid orders','Simulated sales PHP'],...data.daily.map(d=>[d.day,d.orders,(d.booked/100).toFixed(2),d.paid_orders,(d.sales/100).toFixed(2)])]));
    });
    r.get('/unclaimed.csv',requireRole('owner','staff'),async(req,res)=>{
        const data=await unclaimedReport(db);
        res.attachment('laundrytrack-unclaimed.csv').type('text/csv').send(toCsv([['Claim code','Customer','Service','Status','Received (UTC)','Updated (UTC)'],...data.rows.map(d=>[d.claim_code,d.customer_name,d.service,d.status,d.created_at,d.updated_at])]));
    });
    return r;
}
