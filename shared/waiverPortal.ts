import {z} from "zod";

export const portalSlugSchema=z.string().trim().toLowerCase().regex(/^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$/,"Use 3–48 letters, numbers or hyphens.");
const image=z.string().max(700000).regex(/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/).nullable();
export const waiverPortalCardSchema=z.object({
 formId:z.number().int().positive(),
 visible:z.boolean(),
 description:z.string().trim().max(400),
 image:image,
});
export const waiverPortalSchema=z.object({
 slug:portalSlugSchema,
 businessName:z.string().trim().min(1).max(100),
 welcomeTitle:z.string().trim().min(1).max(100),
 welcomeMessage:z.string().trim().max(800),
 color:z.string().regex(/^#[0-9a-fA-F]{6}$/),
 logo:image,
 banner:image,
 autoInclude:z.boolean(),
 published:z.boolean(),
 cards:z.array(waiverPortalCardSchema).max(100),
}).superRefine((value,ctx)=>{
 if(new Set(value.cards.map(c=>c.formId)).size!==value.cards.length)ctx.addIssue({code:"custom",path:["cards"],message:"A waiver can only appear once."});
 if((value.logo?.length??0)+(value.banner?.length??0)+value.cards.reduce((n,c)=>n+(c.image?.length??0),0)>4_000_000)ctx.addIssue({code:"custom",path:["cards"],message:"Reduce the total size of the portal images to under 3 MB."});
});
export type WaiverPortalConfig=z.infer<typeof waiverPortalSchema>;
export type WaiverPortalCard=z.infer<typeof waiverPortalCardSchema>;
export type PortalWaiver={id:number;title:string;active:boolean;publicToken:string;validityDays:number;signerPolicy?:"either"|"self"|"guardian"};
export function defaultWaiverPortal(name=""):WaiverPortalConfig{
 return {slug:name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,48).replace(/-$/,""),businessName:name,welcomeTitle:"Welcome! Please select a waiver.",welcomeMessage:"Choose the waiver that applies to your visit before participating.",color:"#17365b",logo:null,banner:null,autoInclude:true,published:false,cards:[]};
}
export function orderedPortalForms<T extends PortalWaiver>(forms:T[],config:Pick<WaiverPortalConfig,"cards"|"autoInclude">){
 const map=new Map(forms.map(f=>[f.id,f]));
 const configured=config.cards.flatMap(card=>{const form=map.get(card.formId);if(!form)return [];map.delete(card.formId);return [{form,card}];});
 return [...configured,...Array.from(map.values()).map(form=>({form,card:{formId:form.id,visible:config.autoInclude,description:"",image:null}}))];
}
export function publicPortalCards(forms:PortalWaiver[],config:Pick<WaiverPortalConfig,"cards"|"autoInclude">){
 return orderedPortalForms(forms,config).filter(({form,card})=>form.active&&card.visible).map(({form,card})=>({title:form.title,token:form.publicToken,validityDays:form.validityDays,signerPolicy:form.signerPolicy??"either",description:card.description,image:card.image}));
}
export function portalAudience(policy?:PortalWaiver["signerPolicy"]){
 return policy==="guardian"?"Parent or legal guardian":policy==="self"?"Adult participant":"Adult or parent / guardian";
}
