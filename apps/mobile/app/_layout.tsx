import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: '#1B4D3E' },
          headerTintColor: '#FFFFFF',
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: '#F2FBF7' },
        }}
      >
        <Stack.Screen name="index" options={{ title: 'Dharti | धरती कृषि रेंटल्स' }} />
        <Stack.Screen name="farmer/index" options={{ title: 'किसान सेवा | Farmer Portal' }} />
        <Stack.Screen name="job/[id]" options={{ title: 'Field Job Card | जॉब कार्ड' }} />
      </Stack>
    </>
  );
}
