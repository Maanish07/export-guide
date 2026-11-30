import {createHmac,timingSafeEqual} from 'node:crypto';
export const PRICE=4900;
export function validSignature(secret,data,signature){if(!secret||typeof signature!=='string'||!/^[a-f0-9]{64}$/i.test(signature))return false;return timingSafeEqual(createHmac('sha256',secret).update(data).digest(),Buffer.from(signature,'hex'));}
export function captured(p,order){return !!p&&p.order_id===order.id&&p.amount===order.amount&&p.currency==='INR'&&p.status==='captured'&&p.captured===true&&Number(p.amount_refunded||0)===0;}
export function safeEqual(a,b){const x=Buffer.from(a||''),y=Buffer.from(b||'');return x.length===y.length&&timingSafeEqual(x,y);}
