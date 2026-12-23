import { modelPath } from './glb';
import { z } from 'zod';

const copy = (n: number) => z.string().trim().min(1).max(n);
const photo = copy(500).regex(/^(?:\/(?![\/\\])|https:\/\/)[^\s\\]+$/);
const link = copy(300).regex(/^(?:\/(?![\/\\])[^\s\\]*|(?:https?:\/\/|mailto:|tel:)[^\s\\]+)$/);
const color = z.string().regex(/^#[0-9a-f]{6}$/i).optional();
const side = z.enum(['left','right']).default('right');
const playback = { autoplay: z.boolean().optional(), delay: z.number().int().min(4).max(30).optional() };
const surface = { backgroundColor: color, inkColor: color };
const heading = { title: copy(110), text: copy(600), imageSide: side, ctaLabel: copy(40).optional(), ctaHref: link.optional() };
const frame = z.object({ image: photo, caption: copy(90).optional() });
const chapters = z.array(frame.extend({ caption: copy(90), text: copy(400) })).min(2).max(8);
const collection = z.object({ title: copy(110).optional(), ...surface, stageSize:z.enum(['small','normal','large']).default('normal'),
  showCaptions:z.boolean().default(true), items:z.array(frame).min(3).max(16) });

export const showcaseFields = { scrollTrigger:z.boolean().optional(), ...surface, ...playback, backdrop: z.enum(['orbits','glow','plain']).optional(),
  glowOne: color, glowTwo: color, orbitMotion:z.boolean().optional(), moreLabel:copy(45).optional(), moreHref:link.optional() };

export const sceneSchemas = {
  'text-object': z.object({ ...heading, ...surface, image:photo.optional(), objectColor:color,
    shape:z.enum(['cube','lampe','sculpture','glb']).default('cube'),
    modelUrl:copy(500).regex(modelPath,'Fichier GLB ou adresse HTTPS .glb requis').optional(),
    spin:z.boolean().default(true), duration:z.number().int().min(6).max(60).default(24) }).refine(c=>c.shape!=='glb'||!!c.modelUrl,{path:['modelUrl'],message:'Importez un modèle GLB.'}),
  'text-carousel': z.object({ ...heading, ...surface, ...playback, fit:z.enum(['cover','contain']).default('cover'),
    items:z.array(frame).min(2).max(12) }),
  'image-points': z.object({ title:copy(110), image:photo, alt:copy(160), imageSide:side, ...surface, pointColor:color,
    items:z.array(z.object({ x:z.number().min(0).max(100), y:z.number().min(0).max(100), caption:copy(70), text:copy(340) })).min(1).max(8) }),
  'image-accordion': z.object({ title:copy(110), ...surface, imageSide:side, numbered:z.boolean().default(true), items:chapters }),
  'scroll-story': z.object({ title:copy(110), ...surface, imageSide:side, height:z.enum(['moyenne','grande']).default('moyenne'), items:chapters }),
  'photo-deck':collection, 'photo-ribbon':collection, 'photo-carousel':collection,
};
export type SceneType = keyof typeof sceneSchemas;
export type Scene<K extends SceneType> = z.infer<(typeof sceneSchemas)[K]>;
export type ShowcaseSettings = z.infer<typeof showcaseSchema>;
const showcaseSchema = z.object(showcaseFields);
export const photoModes = { 'photo-deck':'deck', 'photo-ribbon':'ribbon', 'photo-carousel':'carousel' } as const;

const room = 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1200';
const chaptersDemo = [
  { image:room, caption:'Le studio', text:'Des tables partagées et des assises basses pour passer du travail en équipe aux échanges informels.' },
  { image:'https://images.unsplash.com/photo-1497366811353-6870744d04b2?auto=format&fit=crop&w=1200', caption:'Les bureaux', text:'La lumière traverse les cloisons vitrées et rejoint le cœur du bâtiment.' },
  { image:'https://images.unsplash.com/photo-1521737604893-d14cc237f11d?auto=format&fit=crop&w=1200', caption:'Les ateliers', text:'Autour de la même table, chacun peut annoter une maquette et proposer une autre piste.' },
];
const pictures = chaptersDemo.map(({image,caption})=>({image,caption}));
const base = { backgroundColor:'', inkColor:'' };
const split = { ...base, imageSide:'right', ctaLabel:'Nous contacter', ctaHref:'/contact' };
const gallery = { ...base, title:'Notre sélection', stageSize:'normal', showCaptions:true, items:pictures };
export const showcaseDefaults = { ...base, backdrop:'orbits', glowOne:'', glowTwo:'', orbitMotion:true, scrollTrigger:false, autoplay:true, delay:8, moreLabel:'', moreHref:'' };
export const sceneDefaults:Record<SceneType,Record<string,unknown>> = {
  'text-object':{...split, title:'Sous tous les angles', text:'Faites pivoter la lampe pour examiner sa finition et retrouver la prise au dos du socle.', shape:'lampe', modelUrl:'', image:'', objectColor:'', spin:true, duration:24},
  'text-carousel':{...split, title:'Entrez dans le studio', text:'Du premier croquis à la livraison, découvrez les espaces où nous donnons forme à vos projets.', fit:'cover', autoplay:true, delay:6, items:pictures},
  'image-points':{...base, title:'Un espace à explorer', image:room, alt:'Vue du studio et de ses espaces de travail', imageSide:'left', pointColor:'', items:[
    {x:23,y:62,caption:'Les matières',text:'Des textures naturelles composent une palette de tons chauds.'},
    {x:50,y:28,caption:'La lumière',text:'L’éclairage souligne les volumes et délimite les zones de travail.'},
    {x:78,y:68,caption:'Le mobilier',text:'Une sélection de pièces pour travailler ou faire une pause.'}]},
  'image-accordion':{...base,title:'Les espaces',imageSide:'right',numbered:true,items:chaptersDemo},
  'scroll-story':{...base,title:'Visite guidée',imageSide:'left',height:'moyenne',items:chaptersDemo},
  'photo-deck':{...gallery}, 'photo-ribbon':{...gallery}, 'photo-carousel':{...gallery},
};
const collectionHelp = 'Choisissez 3 à 16 photos, la hauteur de la scène et l’affichage des légendes.';
export const sceneDocs:Record<SceneType,{label:string;fields:string}> = {
  'text-object':{label:'Texte + objet 3D',fields:'Choisissez une lampe, une sculpture, un cube illustré ou votre fichier GLB. Réglez la rotation de 6 à 60 s.'},
  'text-carousel':{label:'Texte + carrousel',fields:'2 à 12 photos avec légendes, cadrage, lecture automatique de 4 à 30 s et bouton.'},
  'image-points':{label:'Image à points interactifs',fields:'1 à 8 repères. Positionnez chaque point en pourcentage depuis la gauche et le haut de la photo.'},
  'image-accordion':{label:'Accordéon illustré',fields:'2 à 8 volets. Chaque titre révèle son texte et sa photo.'},
  'scroll-story':{label:'Récit au défilement',fields:'2 à 8 étapes. Sur grand écran, l’image accompagne la lecture. Chaque étape retrouve sa photo sur mobile.'},
  'photo-deck':{label:'Éventail 3D',fields:collectionHelp}, 'photo-ribbon':{label:'Ruban 3D',fields:collectionHelp},
  'photo-carousel':{label:'Carrousel 3D',fields:collectionHelp},
};
