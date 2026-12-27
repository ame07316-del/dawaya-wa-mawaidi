export default async function handler(req,res){
 if(req.method!=="POST")return res.status(405).json({error:"method"});
 try{
  const {credential,role}=req.body||{};
  if(!credential)return res.status(400).json({error:"credential"});
  const r=await fetch("https://oauth2.googleapis.com/tokeninfo?id_token="+encodeURIComponent(credential));
  const j=await r.json();
  if(!r.ok||j.aud!==process.env.GOOGLE_CLIENT_ID)return res.status(401).json({error:"invalid"});
  return res.status(200).json({user:{id:j.sub,name:j.name||"",email:j.email||"",picture:j.picture||"",role:role||"elder"}});
 }catch{return res.status(500).json({error:"server"})}
}
