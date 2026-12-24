import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme } from '../src/context/ThemeContext';
import { AuthProvider } from '../src/context/AuthContext';
import { AppConfigProvider } from '../src/context/AppConfigContext';
import { CartProvider } from '../src/context/CartContext';
import { OfflineProvider } from '../src/context/OfflineContext';

function RootNavigator() {
  const { colors, isDark } = useTheme();
  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="auth/login" options={{ title: 'Sign In' }} />
        <Stack.Screen name="auth/register" options={{ title: 'Create Account' }} />
        <Stack.Screen name="auth/forgot-password" options={{ title: 'Reset Password' }} />
        <Stack.Screen name="course/[slug]" options={{ title: 'Course Details' }} />
        <Stack.Screen name="learning/[courseId]" options={{ title: 'Classroom' }} />
        <Stack.Screen name="nexpilot/[courseId]" options={{ title: 'NexPilot AI Tutor' }} />
        <Stack.Screen name="exam/[examId]" options={{ title: 'Online Exam' }} />
        <Stack.Screen name="cart" options={{ title: 'Cart & Checkout' }} />
        <Stack.Screen name="orders" options={{ title: 'My Orders' }} />
        <Stack.Screen name="downloads" options={{ title: 'Offline Downloads' }} />
        <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
        <Stack.Screen name="devices" options={{ title: 'Active Devices' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <AppConfigProvider>
            <CartProvider>
              <OfflineProvider>
                <RootNavigator />
              </OfflineProvider>
            </CartProvider>
          </AppConfigProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
