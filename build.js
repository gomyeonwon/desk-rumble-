import {build} from 'esbuild'
import {mkdirSync,copyFileSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const old=gunzipSync(Buffer.from(readFileSync('game.html.gz.b64','utf8'),'base64'))
assert.equal(createHash('sha256').update(old).digest('hex'),'cc87ba6c7b0e3cbc056c7648dd8842b0e2b2d32e72e976f7c58f342d49aacf40')
assert.ok(old.equals(readFileSync('legacy/index.html')))
mkdirSync('dist/legacy',{recursive:true})
copyFileSync('legacy/index.html','dist/legacy/index.html')
for(const file of ['index.html','style.css'])copyFileSync('src/'+file,'dist/'+file)
await build({entryPoints:['src/main.js'],bundle:true,minify:true,outfile:'dist/game.js',target:'es2020'})
