import { Router } from 'express';
import { requireAuth, requireRole, requireJson } from '../middleware/auth.js';
import { orderError } from '../services/orders.js';
import * as payments from '../services/payments.js';
export function createPaymentRouter(db,options={}) {
    const r=Router();
    r.use((req,res,next)=>{res.set('Cache-Control','no-store');next();});
    r.post('/webhook',requireJson,async(req,res)=>{
        const expected=options.webhookToken??process.env.XENDIT_WEBHOOK_TOKEN;
        if(!expected)throw orderError(503,'Webhook is not configured.');
        if(!payments.validWebhookToken(req.get('x-callback-token'),expected))throw orderError(401,'Invalid webhook token.');
        await payments.handlePaymentWebhook(db,req.body,options.client);res.status(200).json({received:true});
    });
    r.use(requireAuth(db));
    r.get('/',async(req,res)=>res.json({payments:await payments.listPayments(db,req.user)}));
    r.get('/orders/:id',async(req,res)=>res.json({payment:await payments.getPayment(db,Number(req.params.id),req.user)}));
    r.post('/orders/:id/checkout',requireRole('customer'),requireJson,async(req,res)=>res.json({payment:await payments.startPayment(db,Number(req.params.id),req.user,options.client)}));
    r.post('/orders/:id/refresh',requireJson,async(req,res)=>res.json({payment:await payments.refreshPayment(db,Number(req.params.id),req.user,options.client)}));
    r.post('/orders/:id/recover',requireRole('owner'),requireJson,async(req,res)=>res.json({payment:await payments.recoverPayment(db,Number(req.params.id),req.user,req.body.sessionId,options.client)}));
    return r;
}
