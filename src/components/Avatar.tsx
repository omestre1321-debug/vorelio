import{useEffect,useState}from'react';
import{avatarDownloadUrl}from'../services/storage';
import type{Presence}from'../types/models';
function initials(name:string){return name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase()||'V';}
export function Avatar({path,name,size='md',presence,showPresence=false}:{path:string|null|undefined;name:string;size?:'sm'|'md'|'lg';presence?:Presence|'offline';showPresence?:boolean}){
  const[url,setUrl]=useState<string|null>(null);
  useEffect(()=>{let active=true;let objectUrl:string|null=null;setUrl(null);void avatarDownloadUrl(path).then(value=>{if(!value)return;if(active){objectUrl=value;setUrl(value);}else URL.revokeObjectURL(value);});return()=>{active=false;if(objectUrl)URL.revokeObjectURL(objectUrl);};},[path]);
  return <span className={`avatar avatar-${size}`} aria-label={name} title={name}>{url?<img src={url} alt="" referrerPolicy="no-referrer"/>:<span>{initials(name)}</span>}{showPresence&&<i className={`presence presence-${presence??'offline'}`}/>}</span>;
}
