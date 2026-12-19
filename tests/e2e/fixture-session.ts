// Simulate only the authenticated gateway response; never seed browser token storage.
export function fixtureSession(user: {id:string}) {
  const header=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url');
  const payload=Buffer.from(JSON.stringify({sub:user.id,exp:Math.floor(Date.now()/1000)+3600,role:'authenticated',aal:'aal1'})).toString('base64url');
  return {access_token:header+'.'+payload+'.c2ln',refresh_token:'isomo-http-only-session',token_type:'bearer',expires_in:3600,user};
}
