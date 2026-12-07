const { geometryResults } = await import('./verifier-geometrie.mjs');
const { productResults } = await import('./verifier-produit.mjs');
const pass = geometryResults.pass + productResults.pass;
const fail = geometryResults.fail + productResults.fail;
console.log(`\nTOTAL : ${pass} contrôles réussis, ${fail} échoués.`);
process.exitCode = fail ? 1 : 0;
