import test from 'node:test'
import assert from 'node:assert/strict'
import {videosFor,watchalongs} from '../scripts/watchalong-comments.mjs'
import {brightonRows,communityReplies} from '../scripts/community-replies.mjs'
import {decode,empty} from '../scripts/free-round.mjs'
import {postIdentity} from '../src/lib/fan-xi.ts'
const start=Date.parse('2026-12-29T19:30Z'),end=start+86400000
const work=[180,174,176].map(id=>({id,start,match:t=>t.includes('Alpha')?'p':null}))
const date=new Date(start+10000).toISOString()
test('MW18 routes eleven watchalongs, missing keys make no calls and stale fixtures are rejected',async()=>{
  const stat=await watchalongs(work,end,'',()=>assert.fail('no key'))
  assert.equal(stat.videos,11)
  assert.equal(stat.selected,false)
  assert.equal(videosFor(work.map(w=>({...w,start:0})),end).size,0)
})
test('private sample excludes creator, self-replies, mismatched parents, edits, duplicates and late messages',async()=>{
  let calls=0
  const stat=await watchalongs(work,end,'test',async(path,params)=>{
    calls++
    if(path==='videos')return {items:[{id:params.id.split(',')[0],snippet:{channelId:'owner'},liveStreamingDetails:{actualStartTime:date}}]}
    assert.equal(path,'commentThreads')
    const message=(id,author,extra={})=>({id,snippet:{videoId:params.videoId,textDisplay:'Alpha was outstanding',publishedAt:date,updatedAt:date,authorChannelId:{value:author},...extra}})
    const reply=message('2','fan',{parentId:'1'})
    return {items:[{snippet:{topLevelComment:message('1','a')},replies:{comments:[reply,reply,message('3','a',{parentId:'1'}),message('4','owner',{parentId:'1'}),message('5','b',{parentId:'2'}),message('6','c',{parentId:'1',updatedAt:'later'}),message('7','d',{parentId:'1',publishedAt:new Date(end).toISOString(),updatedAt:new Date(end).toISOString()})]}}]}
  })
  assert.equal(calls,2)
  assert.equal(stat.received,2)
  assert.equal(stat.replies,1)
  assert.equal(stat.mentions,2)
  assert.ok(!JSON.stringify(stat).includes('Alpha'))
})
test('active chat requires separate authorization and only samples text from the correct chat',async()=>{
  const load=async(path,p)=>path==='videos'?{items:[{id:p.id.split(',')[0],snippet:{channelId:'owner'},liveStreamingDetails:{actualStartTime:date,activeLiveChatId:'a'}}]}:
    {items:['a','b'].map(id=>({id,snippet:{liveChatId:id,type:'textMessageEvent',authorChannelId:'fan',publishedAt:date,textMessageDetails:{messageText:'Alpha was outstanding'}}}))}
  assert.equal((await watchalongs(work,end,'test',load)).ok,1)
  assert.equal((await watchalongs(work,end,'test',load,'test')).chat,1)
})
test('Brighton posts require a matching permalink and strip quotes',()=>{
  const path='/threads/motm-spurs-a.421348/'
  const html='data-content="post-1" data-user-id="42" message-attribution-main <a href="'+path+'post-1"><time data-time="1798581294"><div class="bbWrapper"><blockquote>Other player</blockquote>Alpha was outstanding</div></article><div class="js-selectToQuoteEnd">'
  const [row]=brightonRows(html,path)
  assert.equal(row.text,'Alpha was outstanding')
  assert.equal(postIdentity(row.url),undefined)
  assert.equal(brightonRows(html.replace('post-1','post-2'),path).length,0)
  assert.equal(brightonRows(html+'message-lastEdit',path).length,0)
})
test('community threads require direct, unlabelled, same-player replies with a different author',async()=>{
  const s=empty(2026,18)
  const post=(c,text)=>{const did='did:plc:'+c.repeat(24);return {uri:'at://'+did+'/app.bsky.feed.post/abc',author:{did},record:{createdAt:date,text}}}
  const root=post('a','Alpha')
  s.items.push({...decode('Bluesky',root),player:'p',fixture:180,platform:'Bluesky'})
  const reply=(id,parent,text='Alpha')=>{const p=post(id,text);p.record.reply={parent:{uri:parent}};return {post:p}}
  const labelled=reply('b',root.uri)
  labelled.post.author.labels=[{}]
  const replies=[labelled,reply('a',root.uri),reply('c','different'),reply('d',root.uri,'Other'),reply('e',root.uri)]
  const stats=await communityReplies(work,s,end,async url=>url.includes("getPosts?")?{posts:[{...root,replyCount:5}]}:{thread:{post:root,replies}},decode,(w,key,[p])=>s.items.push({...decode(key,p),player:'p',fixture:w.id}))
  assert.equal(stats.received,2)
  assert.equal(s.items.filter(i=>i.directReply).length,1)
})

import {brighton} from '../scripts/community-replies.mjs'
test('North Stand Chat associates only present, in-window, different-author parents',async()=>{
  const path='/threads/motm-spurs-a.421348/'
  const post=(id,author,parent)=>'<article data-content="post-'+id+'" data-user-id="'+author+'"><div class="message-attribution-main"><a href="'+path+'post-'+id+'"><time data-time="1798581294"></time></a></div><div class="bbWrapper"><blockquote data-source="post: '+parent+'">Not original</blockquote>Alpha was outstanding</div></article><div class="js-selectToQuoteEnd">'
  const pages=['<a href="'+path+'">',post(1,1,99)+post(2,2,1)+post(3,1,1)]
  const received=[]
  const result=await brighton([{codes:['TOT','BHA'],names:['Tottenham','Brighton'],start}],end,async()=>pages.shift(),(w,k,[p])=>received.push(p))
  assert.equal(result.replies,1)
  assert.equal(received.length,3)
  assert.equal(received[1].forumReply,true)
  assert.equal(received[2].forumReply,undefined)
})
