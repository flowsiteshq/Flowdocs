import {applyCompanySeals} from "./sealPdf";
import {type BrandKit} from "../shared/brandKit";
import {sealPlacementsSchema,type SealPlacement} from "../shared/sealPlacement";

/** Render the same branding artwork that saving a prepared draft would render,
 * without writing any PDF, recipient record, field or audit event. */
export async function renderDraftLayoutPreview(base:Uint8Array,brand:BrandKit,placements:SealPlacement[]){
  const parsed=sealPlacementsSchema.parse(placements);
  if(!parsed.length)return base;
  if(parsed.some(p=>p.kind!=="logo")&&(!brand.companyName||(brand.sealCenter==="logo"?!brand.logo:!brand.monogram)))throw Error("Save a company seal in your Brand Center first");
  if(parsed.some(p=>p.kind==="logo")&&!brand.logo)throw Error("Upload a company logo in your Brand Center first");
  return applyCompanySeals(base,brand,parsed);
}
