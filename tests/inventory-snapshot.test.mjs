import {test} from "node:test";
import assert from "node:assert/strict";
import {exportLoader} from "./helpers/load-export-typescript.mjs";
const {validateInventory,inventoryTotals}=exportLoader()("lib/inventory-snapshot.ts");
const a={sku:"001",warehouse:"A",customer:"C01",location:"0002",property:"良品",barcode:"00011",total:10,available:0,locked:10};
test("inventory snapshot preserves identifiers, locked inventory and distinct stock properties",()=>{
  const rows=validateInventory([a,{...a,property:"退件",total:"2",available:"2",locked:"0"}]);
  assert.equal(rows[0].sku,"001");
  assert.equal(rows[0].location,"0002");
  assert.equal(rows[0].barcode,"00011");
  assert.deepEqual(inventoryTotals(rows),{total:12,available:2,locked:10});
});
test("invalid or ambiguous inventory imports are rejected as a whole",()=>{
  for(const entries of [[],[a,a],[a,{...a,warehouse:"B"}],[{...a,sku:" "}],[{...a,total:9}],[{...a,locked:-1}],[{...a,total:0.5}]]){
    assert.throws(()=>validateInventory(entries));
  }
});
