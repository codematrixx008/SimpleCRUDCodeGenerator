// Generate a separate fresh-install SQL file for a disposable database only.
// The production Combined_Setup.sql is never modified by this script.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const canonical=resolve(root,'database/Utilities/Combined_Setup.sql');
if(!process.argv[2]) throw Error('Specify an output file outside the production database source tree.');
const output=resolve(process.argv[2]);
if(output===canonical || output.startsWith(resolve(root,'database')+'/') || output.startsWith(resolve(root,'database')+'\\')) throw Error('Do not write a test fixture into the production database folder.');
const base=readFileSync(canonical,'utf8');
const source=readFileSync(resolve(root,'database/Views/RelatedEntityOwners.sql'),'utf8').trim();
if(!base.includes(source)) throw Error('Rebuild canonical SQL first.');
const expanded=source.replace("WHERE t.entityTypeCode=N'EMP' AND t.isActive=1;",`WHERE t.entityTypeCode=N'EMP' AND t.isActive=1
UNION ALL
SELECT t.entityTypeId,t.entityTypeCode,o.EntityId,o.DisplayName,CONVERT(bit,1)
FROM dbo.EntityTypes t LEFT JOIN dbo.RelatedOwnerTestFixture o ON 1=1
WHERE t.entityTypeCode=N'TEST_OWNER' AND t.isActive=1;`);
if(expanded===source) throw Error('Owner view changed; review fixture generator.');
const fixture=`-- TEST ONLY: separate disposable fresh database.
CREATE TABLE dbo.RelatedOwnerTestFixture (
 EntityId nvarchar(64) COLLATE Latin1_General_100_BIN2 NOT NULL PRIMARY KEY,
 DisplayName nvarchar(300) NOT NULL
);
GO
${expanded}`;
const seed=`\n-- TEST ONLY: add owners AFTER canonical fresh-install verification.
INSERT dbo.EntityTypes(entityTypeId,entityTypeCode,entityTypeName,isActive)
VALUES(990001,N'TEST_OWNER',N'Test owner',1),(990002,N'UNREGISTERED_TEST',N'Unregistered test',1);
INSERT dbo.RelatedOwnerTestFixture(EntityId,DisplayName)
VALUES(N'1',N'Same ID as Employee 1'),(N'A-1',N'Uppercase ID'),(N'a-1',N'Lowercase ID');
GO
`;
writeFileSync(output,base.replace(source,fixture)+seed,{flag:'wx'});
console.log('Created isolated test-only fresh setup:',output);
