// True when this module is the command being run. Compares real file URLs, so a
// folder with spaces or a link in the path does not turn the command into a no-op.
import {realpathSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

export function isMain(url){
 try{return url===pathToFileURL(realpathSync(process.argv[1])).href}catch{return false}
}
