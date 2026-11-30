import {useRef,useState} from 'react';
import {Link} from '@tanstack/react-router';
import {ArrowUpRight} from 'lucide-react';
import {HOME,visible} from '@/content/home';
import {MEDIA} from '@/content/media';
import {Button} from '@/components/ui/button';
import {MaskLines,SceneHeading,WipeButton,MagneticButton} from './Primitives';
import {ContactForm} from './LeadForms';
import {JournalCards} from './JournalCards';
import {Gallery3D} from './Gallery3D';

const TEAM_GALLERY = Object.values(MEDIA)
 .filter(media=>media.id.startsWith('team-'))
 .map(({src,alt})=>({src,alt}));

export function Journal({reduced}:{reduced:boolean}){
 return <section id="journal" data-theme="paper" className="section journal-film" data-reduced={reduced}><div className="container"><SceneHeading label={HOME.labels.journal}/><div className="section-title-row"><h2>{HOME.journalTitle}</h2><WipeButton asChild><Link to="/journal">{HOME.journalLink}</Link></WipeButton></div>
 <JournalCards/></div></section>;
}
export function Team({reduced}:{reduced:boolean}){
 const headingRef=useRef<HTMLHeadingElement>(null);
 return <section data-theme="ink" className="section team-film" data-reduced={reduced}><div className="container"><SceneHeading label={HOME.labels.team}/><div className="team-intro"><h2 ref={headingRef}>{HOME.team.title}</h2><div><p>{HOME.team.copy}</p><WipeButton asChild><Link to="/careers">{HOME.team.careers}</Link></WipeButton>{HOME.openRoles.filter(r=>visible(r)).map(role=><p key={role.title}><a href={role.url}>{role.title}</a></p>)}</div></div></div><Gallery3D items={TEAM_GALLERY} headingRef={headingRef} reduced={reduced}/></section>;
}
export function Contact({reduced,standalone=false}:{reduced:boolean;standalone?:boolean}){
 const [open,setOpen]=useState(standalone);return <section id="contact" data-theme="signal" className="section contact contact-film"><div className="container"><SceneHeading number="06" label={HOME.labels.contact}/><MaskLines>{standalone?<h1>{HOME.contact.title}</h1>:<h2>{HOME.contact.title}</h2>}</MaskLines><div className="contact-details">{HOME.contact.email.value?<a href={`mailto:${encodeURIComponent(HOME.contact.email.value)}`}>{HOME.contact.email.value}</a>:!import.meta.env.PROD&&<div><span>{HOME.contact.email.label}</span><span className="placeholder-tag">{HOME.labels.placeholder}</span></div>}{HOME.contact.phone.value?<a href={`tel:${HOME.contact.phone.value.replace(/[^+\d]/g,'')}`}>{HOME.contact.phone.value}</a>:!import.meta.env.PROD&&<div><span>{HOME.contact.phone.label}</span><span className="placeholder-tag">{HOME.labels.placeholder}</span></div>}<div>{HOME.contact.replyHours.value?`We reply within ${HOME.contact.replyHours.value} hours.`:import.meta.env.PROD?HOME.contact.replyFallback:<><span>{HOME.contact.replyHours.label}</span><span className="placeholder-tag">{HOME.labels.placeholder}</span></>}</div></div>
 <MagneticButton reduced={reduced}><Button className="ink-button talk-button" aria-expanded={open} aria-controls="contact-mini-form" onClick={()=>setOpen(value=>!value)}><span className="talk-roll"><span>{HOME.contact.cta}</span><span aria-hidden="true">{HOME.contact.roll}</span></span><ArrowUpRight aria-hidden="true"/></Button></MagneticButton><div id="contact-mini-form" hidden={!open}><ContactForm/></div></div></section>;
}