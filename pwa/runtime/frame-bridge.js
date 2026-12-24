/**
 * 注入到内嵌网页的脚本, 浏览器端 (source.html) 与 Worker (source.uri) 共用
 *  - 页面运行在不透明源里, 直接访问 cookie / storage 会抛错, 换成页面内的内存实现
 *  - 提供 ReactNativeWebView.postMessage 与 injectJavaScript 通道
 *  - 链接跳转交给 onShouldStartLoadWithRequest
 *  - 对网页自身域名的 GET 请求交给外层转发 (不透明源会被跨域规则拦截), 不携带任何凭据
 */
const STORAGE = `(function(){
var createStorage=function(){var map=new Map();return{get length(){return map.size},key:function(i){return Array.from(map.keys())[i]||null},getItem:function(k){k=String(k);return map.has(k)?map.get(k):null},setItem:function(k,v){map.set(String(k),String(v))},removeItem:function(k){map.delete(String(k))},clear:function(){map.clear()}}};
['localStorage','sessionStorage'].forEach(function(name){var storage=createStorage();try{Object.defineProperty(window,name,{configurable:true,get:function(){return storage}})}catch(e){}});
var jar=new Map();
try{Object.defineProperty(document,'cookie',{configurable:true,get:function(){return Array.from(jar,function(i){return i.join('=')}).join('; ')},set:function(v){var p=String(v).split(';')[0],i=p.indexOf('=');if(i>0)jar.set(p.slice(0,i).trim(),p.slice(i+1).trim())}})}catch(e){}
var worker={controller:null,ready:new Promise(function(){}),getRegistration:function(){return Promise.resolve()},getRegistrations:function(){return Promise.resolve([])},register:function(){return Promise.reject(new Error('unavailable'))},addEventListener:function(){},removeEventListener:function(){}};
try{Object.defineProperty(navigator,'serviceWorker',{configurable:true,get:function(){return worker}})}catch(e){}
})();`

const CHANNEL = `(function(){
window.ReactNativeWebView={postMessage:function(data){parent.postMessage({__bgmWebView:'message',data:String(data)},'*')},injectedObjectJson:function(){return null}};
addEventListener('message',function(event){if(event.source!==parent||!event.data||event.data.__bgmWebView!=='inject')return;(0,eval)(event.data.script)});
document.addEventListener('click',function(event){
var link=event.target.closest&&event.target.closest('a[href]');
if(!link||event.defaultPrevented)return;
var raw=link.getAttribute('href');
if(!raw||raw.charAt(0)==='#'||/^javascript:/i.test(raw))return;
event.preventDefault();
parent.postMessage({__bgmWebView:'navigate',url:link.href},'*');
});
})();`

const FETCH = `(function(){
var native=window.fetch,pending={},count=0;
addEventListener('message',function(event){
var data=event.data;if(event.source!==parent||!data||data.__bgmWebView!=='response')return;
var task=pending[data.id];if(!task)return;delete pending[data.id];
if(data.error)task.reject(new TypeError(data.error));
else task.resolve(new Response(data.body,{status:data.status,headers:{'Content-Type':data.type}}));
});
window.fetch=function(input,init){
var request=typeof input==='object'&&input instanceof Request?input:null,url;
try{url=new URL(request?request.url:String(input),document.baseURI)}catch(e){return native.apply(window,arguments)}
var method=((init&&init.method)||(request&&request.method)||'GET').toUpperCase();
if(method!=='GET'||url.host!==new URL(document.baseURI).host)return native.apply(window,arguments);
return new Promise(function(resolve,reject){
var id=++count;pending[id]={resolve:resolve,reject:reject};
parent.postMessage({__bgmWebView:'fetch',id:id,url:url.href},'*');
});
};
})();`

/** 外层处理网页的 fetch: 只允许访问该网页自身的域名 */
export async function fetchForFrame(url, frameUrl) {
  const target = new URL(url)
  if (!/^https?:$/.test(target.protocol) || target.host !== new URL(frameUrl).host) {
    return { error: 'Failed to fetch' }
  }
  try {
    const response = await fetch(target.href)
    return {
      status: response.status,
      type: response.headers.get('content-type') || 'text/plain',
      body: await response.text()
    }
  } catch {
    return { error: 'Failed to fetch' }
  }
}

export const FRAME_BRIDGE = `<script>${STORAGE}${CHANNEL}${FETCH}</script>`
