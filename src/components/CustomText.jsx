import React from 'react';
import { Text } from 'react-native';

export default function CustomText(props) {
  let weight = '400';
  let isItalic = false;
  let fontSize = 14;

  if (props.style) {
    const flatStyle = Array.isArray(props.style)
      ? Object.assign({}, ...props.style.filter(Boolean))
      : props.style;

    if (flatStyle.fontWeight) weight = String(flatStyle.fontWeight);
    if (flatStyle.fontStyle === 'italic') isItalic = true;
    if (flatStyle.fontSize) fontSize = flatStyle.fontSize;
  }

  let isDisplay = true;
  if (fontSize <= 15) {
    if (weight !== 'bold' && weight !== '700' && weight !== '800' && weight !== '900') {
      isDisplay = false;
    }
  }

  if (props.family === 'Inter') isDisplay = false;
  if (props.family === 'Outfit') isDisplay = true;

  let fontFamily = isDisplay ? 'Outfit_400Regular' : 'Inter_400Regular';

  if (isDisplay) {
    if (weight === '100') fontFamily = 'Outfit_100Thin';
    else if (weight === '200') fontFamily = 'Outfit_200ExtraLight';
    else if (weight === '300') fontFamily = 'Outfit_300Light';
    else if (weight === '400' || weight === 'normal') fontFamily = 'Outfit_400Regular';
    else if (weight === '500') fontFamily = 'Outfit_500Medium';
    else if (weight === '600') fontFamily = 'Outfit_600SemiBold';
    else if (weight === '700' || weight === 'bold') fontFamily = 'Outfit_700Bold';
    else if (weight === '800') fontFamily = 'Outfit_800ExtraBold';
    else if (weight === '900') fontFamily = 'Outfit_900Black';
  } else {

    if (weight === '300' || weight === '200' || weight === '100') fontFamily = 'Inter_300Light';
    else if (weight === '400' || weight === 'normal') fontFamily = 'Inter_400Regular';
    else if (weight === '500') fontFamily = 'Inter_500Medium';
    else if (weight === '600') fontFamily = 'Inter_600SemiBold';
    else if (weight === '700' || weight === 'bold' || weight === '800' || weight === '900') fontFamily = 'Inter_700Bold';
  }

  return (
    <Text {...props} style={[props.style, { fontFamily }]} />
  );
}
