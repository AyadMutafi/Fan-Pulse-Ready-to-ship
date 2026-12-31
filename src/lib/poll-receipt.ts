import { verdicts } from './participation.ts'

export type Receipt = {vote:string;total:number;time:number;counts?:number[]}
export function isSplit(counts:unknown):counts is number[] {
  return Array.isArray(counts) && counts.length===3 &&
    counts.every(n=>Number.isSafeInteger(n)&&n>=0) &&
    Number.isSafeInteger(counts.reduce((a,b)=>a+b,0))
}
export function validReceipt(data:unknown, now:number):data is Receipt {
  if (!data || typeof data!=='object')return false
  const {vote,total,time,counts}=data as Receipt
  const index=verdicts.findIndex(v=>v===vote)
  return index>=0 && Number.isSafeInteger(time) && time<=now && now-time<21*86400000 &&
    Number.isSafeInteger(total) && total>0 &&
    (counts===undefined || (isSplit(counts) && counts[index]>0 && counts.reduce((a,b)=>a+b,0)===total))
}
