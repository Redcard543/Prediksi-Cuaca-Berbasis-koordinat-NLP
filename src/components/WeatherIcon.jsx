import React, { useEffect, useRef } from 'react';
import { View, Animated, Easing } from 'react-native';
import Svg, {
  Circle, Ellipse, Path, G, Line,
  Defs, LinearGradient, RadialGradient, Stop,
} from 'react-native-svg';

function isNight(hour) {
  if (hour === null || hour === undefined) {
    const h = new Date().getHours();
    return h < 6 || h >= 18;
  }
  return hour < 6 || hour >= 18;
}

function useSpinAnim(duration = 20000) {
  const rot = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(Animated.timing(rot, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true })).start();
  }, [duration]);
  return rot.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
}

function useFloatAnim(duration = 2500, distance = 4) {
  const float = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(float, { toValue: distance, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(float, { toValue: -distance, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(float, { toValue: 0, duration: duration / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true })
      ])
    ).start();
  }, [duration, distance]);
  return float;
}

function usePulseAnim(duration = 2000, min = 0.3, max = 1) {
  const pulse = useRef(new Animated.Value(min)).current;
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: max, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: min, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true })
      ])
    ).start();
  }, [duration, min, max]);
  return pulse;
}

function useRainAnim(duration = 800) {
  const fall = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(Animated.timing(fall, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true })).start();
  }, [duration]);
  const translateY = fall.interpolate({ inputRange: [0, 1], outputRange: [-5, 20] });
  const opacity = fall.interpolate({ inputRange: [0, 0.2, 0.8, 1], outputRange: [0, 1, 1, 0] });
  return { translateY, opacity };
}

function useLightningAnim() {
  const flash = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.delay(1800),
        Animated.timing(flash, { toValue: 1, duration: 40, useNativeDriver: true }),
        Animated.timing(flash, { toValue: 0, duration: 40, useNativeDriver: true }),
        Animated.timing(flash, { toValue: 1, duration: 40, useNativeDriver: true }),
        Animated.timing(flash, { toValue: 0, duration: 400, useNativeDriver: true }),
      ])
    ).start();
  }, []);
  return flash;
}

function useFogAnim(duration = 4000) {
  const pan = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pan, { toValue: 5, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pan, { toValue: -5, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pan, { toValue: 0, duration: duration / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    ).start();
  }, [duration]);
  return pan;
}

function CloudBody({ cx, cy, scale = 1, color = '#fff', shadowColor = '#B0BEC5' }) {
  const sc = (v) => v * scale;
  return (
    <G>
      <Ellipse cx={cx} cy={cy + sc(12)} rx={sc(34)} ry={sc(5)} fill={shadowColor} opacity={0.12} />
      <Ellipse cx={cx} cy={cy + sc(4)} rx={sc(34)} ry={sc(10)} fill={color} />
      <Circle cx={cx - sc(16)} cy={cy - sc(4)} r={sc(13)} fill={color} />
      <Circle cx={cx + sc(2)} cy={cy - sc(12)} r={sc(17)} fill={color} />
      <Circle cx={cx + sc(18)} cy={cy - sc(2)} r={sc(12)} fill={color} />
      <Ellipse cx={cx - sc(2)} cy={cy - sc(18)} rx={sc(7)} ry={sc(5)} fill="#fff" opacity={0.5} />
    </G>
  );
}

function Drop({ x, y, size = 4, color = '#64B5F6' }) {
  return (
    <Path
      d={`M${x},${y - size} Q${x - size * 0.6},${y + size * 0.3} ${x},${y + size} Q${x + size * 0.6},${y + size * 0.3} ${x},${y - size} Z`}
      fill={color}
      opacity={0.85}
    />
  );
}

function Star({ cx, cy, r = 2, color = '#FFF9C4', opacity = 0.8 }) {
  return <Circle cx={cx} cy={cy} r={r} fill={color} opacity={opacity} />;
}

function ClearIcon({ size }) {
  const spin = useSpinAnim();
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={{ position: 'absolute', width: size, height: size, transform: [{ rotate: spin }] }}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg, i) => {
            const rad = (deg * Math.PI) / 180;
            const x1 = 50 + 30 * Math.cos(rad); const y1 = 50 + 30 * Math.sin(rad);
            const x2 = 50 + 42 * Math.cos(rad); const y2 = 50 + 42 * Math.sin(rad);
            return (
              <Line key={i} x1={x1} y1={y1} x2={x2} y2={y2}
                stroke="#FFB300" strokeWidth={3.5} strokeLinecap="round" opacity={0.45} />
            );
          })}
        </Svg>
      </Animated.View>
      <Svg width={size} height={size} viewBox="0 0 100 100" style={{ position: 'absolute' }}>
        <Defs>
          <RadialGradient id="sg" cx="38%" cy="35%" r="55%">
            <Stop offset="0%" stopColor="#FFF9C4" />
            <Stop offset="35%" stopColor="#FFD54F" />
            <Stop offset="100%" stopColor="#F57F17" />
          </RadialGradient>
          <RadialGradient id="sgGlow" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor="#FFD54F" stopOpacity="0.3" />
            <Stop offset="100%" stopColor="#FFD54F" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx={50} cy={50} r={46} fill="url(#sgGlow)" />
        <Circle cx={50} cy={50} r={24} fill="url(#sg)" />
        <Ellipse cx={43} cy={42} rx={8} ry={6} fill="#FFF8E1" opacity={0.55} />
        <Ellipse cx={55} cy={60} rx={6} ry={3} fill="#FF8F00" opacity={0.2} />
      </Svg>
    </View>
  );
}

function ClearNightIcon({ size }) {
  const pulse = usePulseAnim(2000, 0.4, 1);
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 100 100" style={{ position: 'absolute' }}>
        <Defs>
          <RadialGradient id="moonGlow" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor="#FFF9C4" stopOpacity="0.15" />
            <Stop offset="100%" stopColor="#FFF9C4" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="moonFace" cx="35%" cy="35%" r="60%">
            <Stop offset="0%" stopColor="#FFF9C4" />
            <Stop offset="50%" stopColor="#FFE082" />
            <Stop offset="100%" stopColor="#FFD54F" />
          </RadialGradient>
        </Defs>
        <Circle cx={48} cy={46} r={44} fill="url(#moonGlow)" />
        <Circle cx={48} cy={46} r={22} fill="url(#moonFace)" />
        <Circle cx={58} cy={40} r={18} fill="#0a1628" opacity={0.92} />
        <Ellipse cx={40} cy={38} rx={6} ry={4} fill="#FFFDE7" opacity={0.5} />
      </Svg>
      <Animated.View style={{ position: 'absolute', width: size, height: size, opacity: pulse }}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Star cx={78} cy={22} r={2.2} opacity={0.9} />
          <Star cx={20} cy={18} r={1.8} opacity={0.7} />
          <Star cx={72} cy={60} r={1.5} opacity={0.6} />
          <Star cx={14} cy={55} r={1.2} opacity={0.5} />
          <Star cx={82} cy={42} r={1.0} opacity={0.45} />
          <Star cx={30} cy={72} r={1.6} opacity={0.55} />
          <Star cx={68} cy={78} r={1.3} opacity={0.4} />
          <Line x1={76} y1={22} x2={80} y2={22} stroke="#FFF9C4" strokeWidth={0.8} opacity={0.7} />
          <Line x1={78} y1={20} x2={78} y2={24} stroke="#FFF9C4" strokeWidth={0.8} opacity={0.7} />
        </Svg>
      </Animated.View>
    </View>
  );
}

function SunriseIcon({ size }) {
  const float = useFloatAnim(4000, 2);
  const pulse = usePulseAnim(3000, 0.4, 0.9);
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={{ position: 'absolute', width: size, height: size, transform: [{ translateY: float }] }}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <RadialGradient id="sunRiseGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor="#FFCC80" stopOpacity="0.4" />
              <Stop offset="100%" stopColor="#FFCC80" stopOpacity="0" />
            </RadialGradient>
            <RadialGradient id="sunRiseFace" cx="50%" cy="30%" r="60%">
              <Stop offset="0%" stopColor="#FFE082" />
              <Stop offset="60%" stopColor="#FF9800" />
              <Stop offset="100%" stopColor="#E65100" />
            </RadialGradient>
          </Defs>
          <Animated.View style={{ opacity: pulse, position: 'absolute', width: size, height: size }}>
            <Svg width={size} height={size} viewBox="0 0 100 100">
              <Circle cx={50} cy={55} r={35} fill="url(#sunRiseGlow)" />
            </Svg>
          </Animated.View>
          {}
          <Path d="M 25 60 A 25 25 0 0 1 75 60 Z" fill="url(#sunRiseFace)" />
          {}
          <Line x1={15} y1={60} x2={85} y2={60} stroke="#FFB74D" strokeWidth={3} strokeLinecap="round" />
          {}
          {[180, 210, 240, 270, 300, 330, 360].map((deg, i) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <Line key={i} x1={50 + 28 * Math.cos(rad)} y1={60 + 28 * Math.sin(rad)}
                    x2={50 + 38 * Math.cos(rad)} y2={60 + 38 * Math.sin(rad)}
                    stroke="#FFCC80" strokeWidth={2.5} strokeLinecap="round" opacity={0.6} />
            );
          })}
        </Svg>
      </Animated.View>
    </View>
  );
}

function SunsetIcon({ size }) {
  const float = useFloatAnim(4000, 2);
  const pulse = usePulseAnim(3000, 0.4, 0.9);
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={{ position: 'absolute', width: size, height: size, transform: [{ translateY: float }] }}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <RadialGradient id="sunSetGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor="#FFAB91" stopOpacity="0.4" />
              <Stop offset="100%" stopColor="#FFAB91" stopOpacity="0" />
            </RadialGradient>
            <RadialGradient id="sunSetFace" cx="50%" cy="60%" r="60%">
              <Stop offset="0%" stopColor="#FFB74D" />
              <Stop offset="60%" stopColor="#F4511E" />
              <Stop offset="100%" stopColor="#BF360C" />
            </RadialGradient>
          </Defs>
          <Animated.View style={{ opacity: pulse, position: 'absolute', width: size, height: size }}>
            <Svg width={size} height={size} viewBox="0 0 100 100">
              <Circle cx={50} cy={55} r={35} fill="url(#sunSetGlow)" />
            </Svg>
          </Animated.View>
          {}
          <Path d="M 25 60 A 25 25 0 0 1 75 60 Z" fill="url(#sunSetFace)" />
          {}
          <Line x1={15} y1={60} x2={85} y2={60} stroke="#FF8A65" strokeWidth={3} strokeLinecap="round" />
          {}
          {[180, 210, 240, 270, 300, 330, 360].map((deg, i) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <Line key={i} x1={50 + 26 * Math.cos(rad)} y1={60 + 26 * Math.sin(rad)}
                    x2={50 + 34 * Math.cos(rad)} y2={60 + 34 * Math.sin(rad)}
                    stroke="#FFAB91" strokeWidth={2} strokeLinecap="round" opacity={0.5} />
            );
          })}
        </Svg>
      </Animated.View>
    </View>
  );
}

function CloudyIcon({ size }) {
  const float = useFloatAnim(3000, 3);
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 100 100" style={{ position: 'absolute' }}>
        <Defs>
          <RadialGradient id="sg3" cx="38%" cy="35%" r="55%">
            <Stop offset="0%" stopColor="#FFF9C4" />
            <Stop offset="40%" stopColor="#FFD54F" />
            <Stop offset="100%" stopColor="#F9A825" />
          </RadialGradient>
        </Defs>
        <Circle cx={68} cy={28} r={20} fill="url(#sg3)" />
        <Ellipse cx={63} cy={23} rx={6} ry={4} fill="#FFF8E1" opacity={0.45} />
      </Svg>
      <Animated.View style={{ position: 'absolute', width: size, height: size, transform: [{ translateY: float }] }}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <LinearGradient id="cg" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#FFFFFF" />
              <Stop offset="100%" stopColor="#CFD8DC" />
            </LinearGradient>
          </Defs>
          <CloudBody cx={46} cy={56} scale={1.05} color="url(#cg)" shadowColor="#90A4AE" />
        </Svg>
      </Animated.View>
    </View>
  );
}

function CloudyNightIcon({ size }) {
  const float = useFloatAnim(3000, 3);
  const pulse = usePulseAnim(2500, 0.3, 0.8);
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 100 100" style={{ position: 'absolute' }}>
        <Defs>
          <RadialGradient id="moonBehind" cx="35%" cy="35%" r="60%">
            <Stop offset="0%" stopColor="#FFF9C4" />
            <Stop offset="50%" stopColor="#FFE082" />
            <Stop offset="100%" stopColor="#FFD54F" />
          </RadialGradient>
        </Defs>
        <Circle cx={70} cy={26} r={16} fill="url(#moonBehind)" />
        <Circle cx={78} cy={22} r={12} fill="#0a1628" opacity={0.85} />
      </Svg>
      <Animated.View style={{ position: 'absolute', width: size, height: size, opacity: pulse }}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Star cx={18} cy={18} r={1.5} opacity={1} />
          <Star cx={85} cy={14} r={1.2} opacity={1} />
          <Star cx={12} cy={42} r={1.0} opacity={1} />
        </Svg>
      </Animated.View>
      <Animated.View style={{ position: 'absolute', width: size, height: size, transform: [{ translateY: float }] }}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <LinearGradient id="cgn" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#E8EAF6" />
              <Stop offset="100%" stopColor="#9FA8B7" />
            </LinearGradient>
          </Defs>
          <CloudBody cx={46} cy={56} scale={1.05} color="url(#cgn)" shadowColor="#607D8B" />
        </Svg>
      </Animated.View>
    </View>
  );
}

function FogIcon({ size }) {
  const float = useFloatAnim(3500, 2);
  const pan = useFogAnim(4000);
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={{ position: 'absolute', width: size, height: size, transform: [{ translateY: float }] }}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <LinearGradient id="fg" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#ECEFF1" />
              <Stop offset="100%" stopColor="#B0BEC5" />
            </LinearGradient>
          </Defs>
          <CloudBody cx={50} cy={40} scale={0.85} color="url(#fg)" shadowColor="#90A4AE" />
        </Svg>
      </Animated.View>
      <Animated.View style={{ position: 'absolute', width: size, height: size, transform: [{ translateX: pan }] }}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          {[60, 68, 76].map((y, i) => (
            <Line key={i} x1={18 + i * 4} y1={y} x2={82 - i * 4} y2={y}
              stroke="#90A4AE" strokeWidth={3} strokeLinecap="round" opacity={0.35 - i * 0.08} />
          ))}
        </Svg>
      </Animated.View>
    </View>
  );
}

function DrizzleIcon({ size }) {
  const float = useFloatAnim(2500, 2);
  const rain = useRainAnim(900);
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={{ position: 'absolute', width: size, height: size, transform: [{ translateY: rain.translateY }], opacity: rain.opacity }}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Drop x={36} y={58} size={3} color="#90CAF9" />
          <Drop x={50} y={62} size={3} color="#90CAF9" />
          <Drop x={64} y={58} size={3} color="#90CAF9" />
        </Svg>
      </Animated.View>
      <Animated.View style={{ position: 'absolute', width: size, height: size, transform: [{ translateY: float }] }}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <LinearGradient id="dcg" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#FFFFFF" />
              <Stop offset="100%" stopColor="#CFD8DC" />
            </LinearGradient>
          </Defs>
          <CloudBody cx={50} cy={38} scale={0.9} color="url(#dcg)" shadowColor="#90A4AE" />
        </Svg>
      </Animated.View>
    </View>
  );
}

function RainIcon({ size }) {
  const float = useFloatAnim(2000, 3);
  const rain1 = useRainAnim(700);

  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={{ position: 'absolute', width: size, height: size, transform: [{ translateY: rain1.translateY }], opacity: rain1.opacity }}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Drop x={32} y={55} size={4} color="#42A5F5" />
          <Drop x={44} y={61} size={4.5} color="#2196F3" />
          <Drop x={56} y={56} size={4} color="#42A5F5" />
          <Drop x={68} y={62} size={4.5} color="#2196F3" />
        </Svg>
      </Animated.View>
      <Animated.View style={{ position: 'absolute', width: size, height: size, transform: [{ translateY: float }] }}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <LinearGradient id="rcg" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#ECEFF1" />
              <Stop offset="100%" stopColor="#90A4AE" />
            </LinearGradient>
          </Defs>
          <CloudBody cx={50} cy={36} scale={0.9} color="url(#rcg)" shadowColor="#78909C" />
        </Svg>
      </Animated.View>
    </View>
  );
}

function ShowerIcon({ size }) {
  const float = useFloatAnim(1800, 3);
  const rain = useRainAnim(600);
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={{ position: 'absolute', width: size, height: size, transform: [{ translateY: rain.translateY }], opacity: rain.opacity }}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Drop x={30} y={53} size={4.5} color="#1E88E5" />
          <Drop x={40} y={60} size={5} color="#1565C0" />
          <Drop x={50} y={54} size={4.5} color="#1E88E5" />
          <Drop x={60} y={61} size={5} color="#1565C0" />
          <Drop x={70} y={55} size={4.5} color="#1E88E5" />
        </Svg>
      </Animated.View>
      <Animated.View style={{ position: 'absolute', width: size, height: size, transform: [{ translateY: float }] }}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <LinearGradient id="scg" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#B0BEC5" />
              <Stop offset="100%" stopColor="#607D8B" />
            </LinearGradient>
          </Defs>
          <CloudBody cx={50} cy={34} scale={0.9} color="url(#scg)" shadowColor="#455A64" />
        </Svg>
      </Animated.View>
    </View>
  );
}

function StormIcon({ size }) {
  const float = useFloatAnim(1800, 2);
  const rain = useRainAnim(600);
  const flash = useLightningAnim();

  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={{ position: 'absolute', width: size, height: size, transform: [{ translateY: rain.translateY }], opacity: rain.opacity }}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Drop x={30} y={52} size={3.5} color="#42A5F5" />
          <Drop x={70} y={54} size={3.5} color="#42A5F5" />
          <Drop x={36} y={64} size={3} color="#64B5F6" />
          <Drop x={66} y={66} size={3} color="#64B5F6" />
        </Svg>
      </Animated.View>
      <Animated.View style={{ position: 'absolute', width: size, height: size, opacity: flash }}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <LinearGradient id="bolt" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#FFF176" />
              <Stop offset="100%" stopColor="#F9A825" />
            </LinearGradient>
          </Defs>
          <Path d="M52,46 L46,58 L52,58 L46,74 L58,54 L52,54 L58,46 Z" fill="url(#bolt)" />
        </Svg>
      </Animated.View>
      <Animated.View style={{ position: 'absolute', width: size, height: size, transform: [{ translateY: float }] }}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <LinearGradient id="stcg" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#78909C" />
              <Stop offset="100%" stopColor="#37474F" />
            </LinearGradient>
          </Defs>
          <CloudBody cx={50} cy={32} scale={0.88} color="url(#stcg)" shadowColor="#263238" />
        </Svg>
      </Animated.View>
    </View>
  );
}

export default function WeatherIcon({ category, size = 80, hour }) {
  const night = isNight(hour);

  switch (category) {
    case 'clear':
      return night ? <ClearNightIcon size={size} /> : <ClearIcon size={size} />;
    case 'cloudy':
      return night ? <CloudyNightIcon size={size} /> : <CloudyIcon size={size} />;
    case 'fog':     return <FogIcon size={size} />;
    case 'drizzle': return <DrizzleIcon size={size} />;
    case 'rain':    return <RainIcon size={size} />;
    case 'shower':  return <ShowerIcon size={size} />;
    case 'storm':   return <StormIcon size={size} />;
    case 'sunrise': return <SunriseIcon size={size} />;
    case 'sunset':  return <SunsetIcon size={size} />;
    default:
      return night ? <CloudyNightIcon size={size} /> : <CloudyIcon size={size} />;
  }
}
