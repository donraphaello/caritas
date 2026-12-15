export default {fetch(req){
 const url=new URL(req.url),p=url.pathname
 if(req.method!=='GET'&&req.method!=='HEAD')return new Response(null,{status:405})
 if(p==='/logo.webp')return pic(logo,'webp')
 if(p==='/ikon.png')return pic(ico,'png')
 if(p==='/demo.js')return new Response(bundle,{headers:{'content-type':'application/javascript;charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'}})
 if(p==='/admin')return Response.redirect(url.origin+'/frivillig?del=nett',302)
 if(p==='/minside')return Response.redirect(url.origin+'/frivillig?del=minside',302)
 if(!['/','/norsk','/bidra','/kontakt','/aktiviteter','/frivillig','/deltaker','/ut'].includes(p))return new Response(null,{status:404})
 return new Response('<!doctype html><html lang="nb"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Demo · Caritas Hønefoss</title><link rel="icon" href="/ikon.png"><script defer src="/demo.js"></script></head><body><noscript>Slå på JavaScript for å prøve demoen.</noscript></body></html>',{headers:{'content-type':'text/html;charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; img-src 'self' data:; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors https://caritas.katolsk.workers.dev https://xn--caritashnefoss-xqb.no"}})
}}