import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { useFonts, Outfit_100Thin, Outfit_200ExtraLight, Outfit_300Light, Outfit_400Regular, Outfit_500Medium, Outfit_600SemiBold, Outfit_700Bold, Outfit_800ExtraBold, Outfit_900Black } from '@expo-google-fonts/outfit';
import { Inter_300Light, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';

import MapScreen from './src/screens/MapScreen';
import WeatherSummaryScreen from './src/screens/WeatherSummaryScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import HourlyScreen from './src/screens/HourlyScreen';
import WeeklyDetailScreen from './src/screens/WeeklyDetailScreen';
import MonthlyForecastScreen from './src/screens/MonthlyForecastScreen';

const Stack = createNativeStackNavigator();

function AppNavigator() {
  const { theme } = useTheme();
  return (
    <NavigationContainer>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.bg },
          animation: 'slide_from_right',
        }}>
        <Stack.Screen name="Map" component={MapScreen} />
        <Stack.Screen name="WeatherSummary" component={WeatherSummaryScreen}
          options={{ animation: 'fade' }} />
        <Stack.Screen name="Dashboard" component={DashboardScreen} />
        <Stack.Screen name="Hourly" component={HourlyScreen} />
        <Stack.Screen name="WeeklyDetail" component={WeeklyDetailScreen} />
        <Stack.Screen name="MonthlyForecast" component={MonthlyForecastScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  let [fontsLoaded] = useFonts({
    Outfit_100Thin, Outfit_200ExtraLight, Outfit_300Light, Outfit_400Regular, Outfit_500Medium, Outfit_600SemiBold, Outfit_700Bold, Outfit_800ExtraBold, Outfit_900Black,
    Inter_300Light, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold
  });

  if (!fontsLoaded) {
    return null; // Ensure we load fonts before showing app
  }

  return (
    <ThemeProvider>
      <AppNavigator />
    </ThemeProvider>
  );
}