import { z } from "zod";
export const brandColors={navy:"#17365b",blue:"#2366ae",gold:"#94702e",black:"#282b31",teal:"#176b68"} as const;
export const brandKitSchema=z.object({
  companyName:z.string().trim().max(60).regex(/^[\x20-\x7eÀ-ÿ]*$/,"Use letters, numbers and standard punctuation."),
  monogram:z.string().trim().max(4).regex(/^[A-Za-z0-9]*$/),
  color:z.enum(["navy","blue","gold","black","teal"]),
  style:z.enum(["round","square"]),
  showLogo:z.boolean(),showSeal:z.boolean(),
  logo:z.string().max(700000).nullable(),
}).superRefine((v,c)=>{
  if(v.showSeal&&(!v.companyName||!v.monogram))c.addIssue({code:"custom",path:["companyName"],message:"Enter a company name and monogram for the seal."});
  if(v.showLogo&&!v.logo)c.addIssue({code:"custom",path:["logo"],message:"Upload a logo first."});
});
export type BrandKit=z.infer<typeof brandKitSchema>;
export const defaultBrandKit:BrandKit={companyName:"",monogram:"",color:"navy",style:"round",showLogo:false,showSeal:false,logo:null};
