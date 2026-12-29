/** Iconos dibujados en la propia interfaz: se ven igual en cualquier Windows y toman el color del texto. */
const LINE = {
  settings: <><path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><circle cx="16" cy="7" r="3" /><circle cx="8" cy="17" r="3" /></>,
  skin: <><circle cx="12" cy="8" r="4" /><path d="M4.5 20c.8-3.8 3.7-6 7.5-6s6.700 2.200 7.500 6" /></>,
  phone: <><rect x="6.500" y="2.500" width="11" height="19" rx="2.500" /><path d="M10.500 18.500h3" /></>
};
const SOLID = {
  play: <path d="M7 4.600v14.800c0 .9 1 1.500 1.800 1l11.700-7.400a1.200 1.200 0 0 0 0-2L8.800 3.600C8 3.100 7 3.700 7 4.600z" />,
  discord: <path d="M19.600 5.200A17 17 0 0 0 15.300 3.900l-.5 1.100a15.700 15.700 0 0 0-5.600 0l-.5-1.100a17 17 0 0 0-4.300 1.300C1.700 9.200 1 13.100 1.300 17a17 17 0 0 0 5.300 2.700l1.100-1.800-1.700-.8.4-.3a12.200 12.200 0 0 0 11.200 0l.4.3-1.700.8 1.100 1.800a17 17 0 0 0 5.300-2.700c.4-4.500-.8-8.400-3.100-11.800zM8.500 14.600c-1 0-1.900-1-1.900-2.100s.8-2.100 1.900-2.100 1.900 1 1.900 2.100-.8 2.100-1.900 2.100zm7 0c-1 0-1.900-1-1.900-2.100s.8-2.100 1.900-2.100 1.900 1 1.900 2.100-.8 2.100-1.900 2.100z" />
};

export type IconName = keyof typeof LINE | keyof typeof SOLID;

export default function Icon({ name }: { name: IconName }) {
  return name in SOLID
    ? <svg className="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{SOLID[name as keyof typeof SOLID]}</svg>
    : <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{LINE[name as keyof typeof LINE]}</svg>;
}
