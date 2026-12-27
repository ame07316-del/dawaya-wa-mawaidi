export async function onRequestGet({env}){
 return Response.json({googleClientId:env.GOOGLE_CLIENT_ID||""},{headers:{"cache-control":"no-store","access-control-allow-origin":"*"}});
}
