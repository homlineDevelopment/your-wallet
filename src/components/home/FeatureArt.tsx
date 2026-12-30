import { getImageProps } from "next/image";
import styles from "./Home.module.css";

const layers = [
  ["#294136", "#10251d", "#416553"],
  ["#528573", "#193c30", "#8abc94"],
  ["#b7f6c3", "#4fbb78", "#deffe4"],
];

const face = "M103 0 Q80 12 103 24 L278 116 Q300 128 322 116 L497 24 Q520 12 497 0 L322 -92 Q300 -104 278 -92Z";

export default function FeatureArt() {
  const { props } = getImageProps({ src: "/ente-bank-logo.png", alt: "", width: 320, height: 320 });
  return <svg className={styles.art} viewBox="0 0 600 540" fill="none" aria-hidden="true">
    <defs>
      <clipPath id="mascot"><circle r="95" /></clipPath>
      <radialGradient id="halo">
        <stop stopColor="#8ffcaa" stopOpacity=".35" />
        <stop offset="1" stopColor="#69c281" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="edge">
        <stop stopColor="#89da9a" /><stop offset=".06" stopColor="#2b6946" />
        <stop offset=".46" stopColor="#437856" /><stop offset=".5" stopColor="#dcffe6" />
        <stop offset=".54" stopColor="#336749" /><stop offset=".91" stopColor="#19452e" />
        <stop offset="1" stopColor="#86d9aa" />
      </linearGradient>
      <linearGradient id="metal" x1="0" x2=".8" y1="0" y2="1">
        <stop stopColor="#43825c" /><stop offset=".24" stopColor="#dcffdf" />
        <stop offset=".42" stopColor="#89d5a3" /><stop offset=".67" stopColor="#346646" />
        <stop offset=".9" stopColor="#c5ffd0" /><stop offset="1" stopColor="#519d70" />
      </linearGradient>
      <linearGradient id="bevel" x2=".75" y2="1">
        <stop stopColor="#fffada" /><stop offset=".4" stopColor="#bc964e" />
        <stop offset=".75" stopColor="#ffe39b" /><stop offset="1" stopColor="#b59966" />
      </linearGradient>
      <filter id="soft" x="-50%" y="-150%" width="200%" height="400%">
        <feGaussianBlur stdDeviation="13" />
      </filter>
      {layers.map(([light, dark], i) => <linearGradient id={`plate-${i}`} key={light} x2=".8" y2="1">
        <stop stopColor={light} /><stop offset="1" stopColor={dark} />
      </linearGradient>)}
    </defs>
    <ellipse cx="300" cy="265" rx="300" ry="268" fill="url(#halo)" />
    <g stroke="#a2edb5" strokeOpacity=".2">
      <ellipse cx="300" cy="262" rx="286" ry="147" transform="rotate(-30 300 262)" strokeDasharray="3 7" />
      <ellipse cx="300" cy="262" rx="286" ry="147" transform="rotate(30 300 262)" />
    </g>
    <g fill="#b5f3c7">
      <circle cx="78" cy="157" r="4" /><circle cx="518" cy="146" r="3" />
      <path d="M467 57q0 19 17 19-17 0-17 19 0-19-17-19 17 0 17-19ZM109 209q0 13 13 13-13 0-13 13 0-13-13-13 13 0 13-13Z" />
    </g>
    <ellipse cx="300" cy="447" rx="176" ry="43" fill="#07100b" opacity=".65" filter="url(#soft)" />
    {layers.map(([, , rim], i) =>
      <g key={rim} transform={`translate(0 ${362 - i * 57})`}>
        <path d="M91.5 12v17q0 6 11.5 12l175 92q22 12 44 0l175-92q11.5-6 11.5-12V12L300 105Z" fill="url(#edge)" opacity={i === 2 ? 1 : .64} stroke={rim} />
        <path d={face} fill={`url(#plate-${i})`} stroke={rim} strokeWidth="1.6" />
        <path d={face} transform="translate(24 1) scale(.92)" stroke={rim} opacity=".6" strokeDasharray={i === 2 ? "4 4" : undefined} />
        {i < 2 && <path d={face} transform="translate(30 -20) scale(.9)" fill="#0b2118" filter="url(#soft)" />}
      </g>
    )}
    <ellipse cx="300" cy="271" rx="134" ry="45" stroke="#e3ffec" strokeOpacity=".52" />
    <ellipse cx="300" cy="271" rx="119" ry="38" stroke="#e3ffec" strokeOpacity=".32" />
    <ellipse cx="300" cy="271" rx="96" ry="18" fill="#0c391b" opacity=".58" filter="url(#soft)" />
    <g transform="translate(290 140) rotate(-5) scale(1.06 1.14)">
      <path d="M0 -106H19a106 106 0 0 1 0 212H0Z" fill="url(#metal)" stroke="#a8efbc" />
      {Array.from({ length: 53 }, (_, index) => {
        const angle = (index - 26) * Math.PI / 54;
        const x = (106 * Math.cos(angle)).toFixed(2);
        const y = (106 * Math.sin(angle)).toFixed(2);
        return <path key={index} d={`M${x} ${y}h18`} stroke="#0d3622" strokeWidth="1.4" opacity=".55" />;
      })}
      <circle r="106" fill="url(#metal)" stroke="#d6ffe3" strokeWidth="2" />
      <image href={props.src} x="-185" y="-188" width="370" height="370" clipPath="url(#mascot)" />
      <circle r="95" stroke="#193e2e" strokeWidth="3" />
      <circle r="97" stroke="url(#bevel)" strokeWidth="2" />
      <path d="M-93 -47A104 104 0 0 1 -18 -102" stroke="white" strokeWidth="3" strokeLinecap="round" opacity=".8" />
      <path d="M-75 -94Q-75 -72 -96 -72Q-75 -72 -75 -50Q-75 -72 -54 -72Q-75 -72 -75 -94" fill="#fffde9" />
    </g>
  </svg>;
}
