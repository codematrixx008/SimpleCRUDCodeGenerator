import { useLayoutEffect } from 'react';
import { appBrand } from '../../config/branding';
import { composeBrowserTitle } from '../../../framework/navigation/browserTitle';
export function useBrowserPageTitle(moduleLabel:string,pageLabel:string,recordLabel?:string) {
  useLayoutEffect(()=>{document.title=composeBrowserTitle(moduleLabel,pageLabel,recordLabel,appBrand.displayName);},[moduleLabel,pageLabel,recordLabel]);
}
