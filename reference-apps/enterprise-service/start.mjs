import {createReferenceServer,tokenAuthorizer} from './server.mjs';
const port=Number(process.env.PORT??8080);
if(!Number.isInteger(port)||port<1||port>65535)throw new TypeError('Invalid port');
const authorize=tokenAuthorizer(process.env.PAGESIGNAL_SERVICE_TOKEN,(process.env.PAGESIGNAL_SERVICE_SCOPES??'').split(',').filter(Boolean));
createReferenceServer({authorize,enableDocs:process.env.PAGESIGNAL_ENABLE_DOCS==='true'}).listen(port,process.env.HOST??'127.0.0.1');
