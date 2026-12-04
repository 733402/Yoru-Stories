import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GameScreen, GameStart } from './src/game/GameScreen';
import { SaveLoadPanel } from './src/game/SaveLoadPanel';
import { AccountScreen } from './src/screens/AccountScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { StoryScreen } from './src/screens/StoryScreen';
import { Route, TitleScreen } from './src/screens/TitleScreen';
import { StoreProvider, useStore } from './src/state/store';
import { Screen } from './src/ui/kit';
import { C } from './src/ui/theme';

function Root() {
  const { saves } = useStore();
  const [route, setRoute] = useState<Route>('title');
  // Each new game gets a fresh key so the game screen fully resets.
  const [game, setGame] = useState<{ key: number; start: GameStart } | null>(null);
  const play = (start: GameStart) => setGame((g) => ({ key: (g?.key ?? 0) + 1, start }));

  if (game) {
    return (
      <GameScreen
        key={game.key}
        start={game.start}
        onStart={play}
        onExit={() => {
          setGame(null);
          setRoute('story');
        }}
      />
    );
  }

  switch (route) {
    case 'story':
      return <StoryScreen onBack={() => setRoute('title')} onPlay={(seriesId, chapterId) => play({ kind: 'new', seriesId, chapterId })} />;
    case 'load':
      return (
        <Screen title="">
          <SaveLoadPanel mode="load" onClose={() => setRoute('title')} onLoad={(save) => play({ kind: 'load', save })} />
        </Screen>
      );
    case 'settings':
      return <SettingsScreen onBack={() => setRoute('title')} />;
    case 'account':
      return <AccountScreen onBack={() => setRoute('title')} />;
    default:
      return <TitleScreen go={setRoute} onContinue={() => saves.auto && play({ kind: 'load', save: saves.auto })} />;
  }
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar hidden />
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <StoreProvider>
          <Root />
        </StoreProvider>
      </View>
    </SafeAreaProvider>
  );
}
