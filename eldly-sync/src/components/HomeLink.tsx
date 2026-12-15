import { ChevronLeft } from 'lucide-react';
export default function HomeLink({onClick,className=''}:{onClick:()=>void;className?:string}) {
  return <button type="button" className={`eldly-back home-link ${className}`} onClick={onClick}><ChevronLeft size={20} aria-hidden="true"/><span>Home</span></button>;
}
