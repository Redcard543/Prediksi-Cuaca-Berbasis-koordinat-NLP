import React from 'react';
import Svg, { Path, Circle, Line, G, Defs, LinearGradient, Stop } from 'react-native-svg';

function WindIcon({ size }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Path d="M4,12 H20 Q26,12 24,7 Q22,3 18,7" stroke="#60a5fa" strokeWidth={2.2} fill="none" strokeLinecap="round" />
      <Path d="M6,18 H22 Q28,18 26,23 Q24,27 20,23" stroke="#93c5fd" strokeWidth={2.2} fill="none" strokeLinecap="round" />
      <Path d="M8,24 H16 Q20,24 19,28" stroke="#bfdbfe" strokeWidth={2} fill="none" strokeLinecap="round" />
    </Svg>
  );
}

function ThermIcon({ size }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Defs><LinearGradient id="tg" x1="0" y1="0" x2="0" y2="1"><Stop offset="0%" stopColor="#fbbf24" /><Stop offset="100%" stopColor="#f87171" /></LinearGradient></Defs>
      <Path d="M16,4 L16,20" stroke="url(#tg)" strokeWidth={4} strokeLinecap="round" />
      <Circle cx={16} cy={24} r={6} fill="#f87171" opacity={0.85} />
      <Circle cx={16} cy={24} r={3} fill="#fef2f2" opacity={0.5} />
      <Path d="M12,6 Q12,3 16,3 Q20,3 20,6 L20,19 Q24,21 24,25 Q24,30 16,30 Q8,30 8,25 Q8,21 12,19 Z" stroke="#d4d4d8" strokeWidth={1.2} fill="none" />
    </Svg>
  );
}

function UvIcon({ size }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Defs><LinearGradient id="ug" x1="0" y1="0" x2="0" y2="1"><Stop offset="0%" stopColor="#fcd34d" /><Stop offset="100%" stopColor="#f59e0b" /></LinearGradient></Defs>
      <Circle cx={16} cy={16} r={7} fill="url(#ug)" />
      <Circle cx={14} cy={14} r={2.5} fill="#fef3c7" opacity={0.5} />
      {[0,45,90,135,180,225,270,315].map((d,i) => {
        const r = (d * Math.PI) / 180;
        return <Line key={i} x1={16+10*Math.cos(r)} y1={16+10*Math.sin(r)} x2={16+14*Math.cos(r)} y2={16+14*Math.sin(r)} stroke="#f59e0b" strokeWidth={2} strokeLinecap="round" opacity={0.6} />;
      })}
    </Svg>
  );
}

function PressureIcon({ size }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Circle cx={16} cy={18} r={12} stroke="#a78bfa" strokeWidth={2} fill="none" opacity={0.3} />
      <Path d="M8,24 Q8,8 16,6 Q24,8 24,24" stroke="#a78bfa" strokeWidth={2} fill="none" strokeLinecap="round" />
      <Line x1={16} y1={18} x2={22} y2={12} stroke="#7c3aed" strokeWidth={2.5} strokeLinecap="round" />
      <Circle cx={16} cy={18} r={2.5} fill="#7c3aed" />
    </Svg>
  );
}

function HumidIcon({ size }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Defs><LinearGradient id="hg" x1="0" y1="0" x2="0" y2="1"><Stop offset="0%" stopColor="#38bdf8" /><Stop offset="100%" stopColor="#0284c7" /></LinearGradient></Defs>
      <Path d="M16,4 Q8,16 8,22 Q8,28 16,28 Q24,28 24,22 Q24,16 16,4 Z" fill="url(#hg)" />
      <Path d="M13,18 Q13,14 16,10" stroke="#e0f2fe" strokeWidth={2} strokeLinecap="round" fill="none" opacity={0.5} />
    </Svg>
  );
}

function VisibilityIcon({ size }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Path d="M2,16 Q8,6 16,6 Q24,6 30,16 Q24,26 16,26 Q8,26 2,16 Z" stroke="#34d399" strokeWidth={1.8} fill="none" />
      <Circle cx={16} cy={16} r={6} fill="#34d399" opacity={0.2} />
      <Circle cx={16} cy={16} r={3.5} fill="#34d399" />
      <Circle cx={14.5} cy={14.5} r={1.2} fill="#d1fae5" opacity={0.6} />
    </Svg>
  );
}

function RainIcon({ size }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Path d="M8,14 Q4,14 4,10 Q4,6 10,5 Q12,2 16,2 Q22,2 23,6 Q28,7 28,12 Q28,16 24,16 Z" fill="#94a3b8" opacity={0.4} />
      <Path d="M10,20 L8,26" stroke="#60a5fa" strokeWidth={2} strokeLinecap="round" />
      <Path d="M16,20 L14,26" stroke="#3b82f6" strokeWidth={2} strokeLinecap="round" />
      <Path d="M22,20 L20,26" stroke="#60a5fa" strokeWidth={2} strokeLinecap="round" />
      <Path d="M13,24 L11,30" stroke="#93c5fd" strokeWidth={1.5} strokeLinecap="round" />
      <Path d="M19,24 L17,30" stroke="#93c5fd" strokeWidth={1.5} strokeLinecap="round" />
    </Svg>
  );
}

function CloudIcon({ size }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Defs><LinearGradient id="clg" x1="0" y1="0" x2="0" y2="1"><Stop offset="0%" stopColor="#e2e8f0" /><Stop offset="100%" stopColor="#94a3b8" /></LinearGradient></Defs>
      <Circle cx={12} cy={16} r={7} fill="url(#clg)" />
      <Circle cx={20} cy={14} r={8} fill="url(#clg)" />
      <Circle cx={26} cy={18} r={5} fill="url(#clg)" />
      <Path d="M5,20 H28 Q30,20 30,22 L30,23 Q30,24 28,24 L5,24 Q3,24 3,22 L3,21 Q3,20 5,20 Z" fill="url(#clg)" />
    </Svg>
  );
}

const ICONS = {
  wind: WindIcon, therm: ThermIcon, uv: UvIcon, pressure: PressureIcon,
  humid: HumidIcon, visibility: VisibilityIcon, rain: RainIcon, cloud: CloudIcon,
};

export default function MetricIcon({ type, size = 28 }) {
  const Icon = ICONS[type] || CloudIcon;
  return <Icon size={size} />;
}
