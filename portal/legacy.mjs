export default {fetch(req){
 const path=new URL(req.url).pathname
 if(req.method!=='GET'&&req.method!=='HEAD')return Response.json("Kursportalen er flyttet. Last siden på nytt.",{status:410})
 return Response.redirect('https://caritas.katolsk.workers.dev'+(path==='/admin'?'/frivillig?del=kurs':'/norsk'),302)
}}