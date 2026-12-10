// Curated, openly licensed Fontsource fonts stored with the application.
// Gallery design is original to FlowDocs, not a replica of another service.
export const SIGNATURE_GALLERY = [
  {id:"allura",family:"Allura",label:"Allura",category:"Elegant"},
  {id:"alex-brush",family:"Alex Brush",label:"Alex Brush",category:"Elegant"},
  {id:"arizonia",family:"Arizonia",label:"Arizonia",category:"Elegant"},
  {id:"birthstone",family:"Birthstone",label:"Birthstone",category:"Elegant"},
  {id:"bonheur-royale",family:"Bonheur Royale",label:"Bonheur Royale",category:"Elegant"},
  {id:"caveat",family:"Caveat",label:"Caveat",category:"Handwritten"},
  {id:"comforter",family:"Comforter",label:"Comforter",category:"Expressive"},
  {id:"corinthia",family:"Corinthia",label:"Corinthia",category:"Elegant"},
  {id:"dancing-script",family:"Dancing Script",label:"Dancing Script",category:"Expressive"},
  {id:"edu-nsw-act-foundation",family:"Edu NSW ACT Foundation",label:"Edu Foundation",category:"Handwritten"},
  {id:"grape-nuts",family:"Grape Nuts",label:"Grape Nuts",category:"Handwritten"},
  {id:"great-vibes",family:"Great Vibes",label:"Great Vibes",category:"Elegant"},
  {id:"herr-von-muellerhoff",family:"Herr Von Muellerhoff",label:"Muellerhoff",category:"Elegant"},
  {id:"italianno",family:"Italianno",label:"Italianno",category:"Elegant"},
  {id:"kaushan-script",family:"Kaushan Script",label:"Kaushan Script",category:"Expressive"},
  {id:"kristi",family:"Kristi",label:"Kristi",category:"Handwritten"},
  {id:"mrs-saint-delafield",family:"Mrs Saint Delafield",label:"Saint Delafield",category:"Elegant"},
  {id:"mr-dafoe",family:"Mr Dafoe",label:"Mr Dafoe",category:"Expressive"},
  {id:"nanum-pen-script",family:"Nanum Pen Script",label:"Nanum Pen",category:"Handwritten"},
  {id:"oooh-baby",family:"Oooh Baby",label:"Oooh Baby",category:"Handwritten"},
  {id:"parisienne",family:"Parisienne",label:"Parisienne",category:"Elegant"},
  {id:"pinyon-script",family:"Pinyon Script",label:"Pinyon Script",category:"Elegant"},
  {id:"rouge-script",family:"Rouge Script",label:"Rouge Script",category:"Elegant"},
  {id:"sacramento",family:"Sacramento",label:"Sacramento",category:"Handwritten"},
  {id:"satisfy",family:"Satisfy",label:"Satisfy",category:"Expressive"},
] as const;
export type GalleryStyle=typeof SIGNATURE_GALLERY[number]["id"];
export type GalleryCategory="All"|"Elegant"|"Handwritten"|"Expressive";
export const galleryStyle=(id:GalleryStyle)=>SIGNATURE_GALLERY.find(s=>s.id===id)??SIGNATURE_GALLERY[0];
