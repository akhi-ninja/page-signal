# PageSignal Connectors

Experimental MIT-licensed Node.js 22+ ESM SDK for synthetic connector execution, evidence mapping and deterministic source reconciliation. Package release candidate v0.1.0; registry availability must be verified.

```js
import { createConnectorHub, mapConnectorFields } from '@pagesignal/connectors';
const hub = createConnectorHub([{
 id:'sample', name:'Sample', category:'demo', synthetic:true,
 execute:async()=>({fields:[{key:'name',value:'Example',evidence:'Synthetic fixture'}]})
}]);
const result=await hub.test('sample',{synthetic:true});
console.log(mapConnectorFields(result,[{source:'name',target:'company_name'}]));
```

Subpath exports: `/intelligence`, `/custom`, `/catalog`, `/discovery`. See CATALOG.md and INTELLIGENCE.md for capabilities and limitations. Custom endpoint definitions simulate supplied response objects; they do not perform network requests. Hosted credential storage and authorized HTTP transport are separate server features, not bundled in this SDK. Catalog entries are not necessarily live integrations. Candidate results require review. No built-in TypeScript declarations in this initial package. A synthetic marker is not a privacy or security control. 
