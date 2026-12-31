# PageSignal Connectors

Experimental MIT-licensed Node.js 22+ ESM SDK for synthetic connector execution, evidence mapping and deterministic source reconciliation. Install with `npm install @pagesignal/connectors`.

```js
import { createConnectorHub, mapConnectorFields } from '@pagesignal/connectors';
const hub = createConnectorHub([{
 id:'sample', name:'Sample', category:'demo', synthetic:true,
 execute:async()=>({fields:[{key:'name',value:'Example',evidence:'Synthetic fixture'}]})
}]);
const result=await hub.test('sample',{synthetic:true});
if (result.status === 'candidate') {
  console.log(mapConnectorFields(result,[{source:'name',target:'company_name'}]));
}
```

Subpath exports include `/intelligence`, `/custom`, `/catalog`, `/discovery`. See CATALOG.md and INTELLIGENCE.md for capabilities and limitations. Custom endpoint definitions simulate supplied response objects; they do not perform network requests. Hosted credential storage and authorized HTTP transport are separate server features, not bundled in this SDK. Catalog entries are not necessarily live integrations. Candidate results require review. A synthetic marker is not a privacy or security control.

This source tree includes TypeScript declarations for all five entry points. After installing the root development dependencies, run `npm run test:types` from this directory to check the strict consumer example.
