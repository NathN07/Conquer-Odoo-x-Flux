import { useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { buildSignatureDataUrl } from '../lib/signature-svg';

export function SignatureCanvas({
  onChange,
}: {
  onChange: (dataUrl: string | null) => void;
}) {
  const [paths, setPaths] = useState<string[]>([]);
  const [currentPath, setCurrentPath] = useState<string>('');

  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (evt) => {
      const { locationX, locationY } = evt.nativeEvent;
      setCurrentPath(`M ${locationX.toFixed(1)} ${locationY.toFixed(1)}`);
    },
    onPanResponderMove: (evt) => {
      const { locationX, locationY } = evt.nativeEvent;
      setCurrentPath((prev) => `${prev} L ${locationX.toFixed(1)} ${locationY.toFixed(1)}`);
    },
    onPanResponderRelease: () => {
      if (!currentPath) return;
      const next = [...paths, currentPath];
      setPaths(next);
      setCurrentPath('');
      onChange(buildSignatureDataUrl(next));
    },
  });

  const handleClear = () => {
    setPaths([]);
    setCurrentPath('');
    onChange(null);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Text style={styles.label}>Farmer Signature / किसान के हस्ताक्षर</Text>
        <Pressable style={styles.clearBtn} onPress={handleClear}>
          <Text style={styles.clearText}>Clear</Text>
        </Pressable>
      </View>
      <View style={styles.pad} {...panResponder.panHandlers}>
        <Svg height="160" width="100%" viewBox="0 0 340 160">
          {paths.map((d, idx) => (
            <Path
              key={idx}
              d={d}
              stroke="#091712"
              strokeWidth={3}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
          {currentPath ? (
            <Path
              d={currentPath}
              stroke="#091712"
              strokeWidth={3}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}
        </Svg>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 14, fontWeight: '700', color: '#091712' },
  clearBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#E2F5EC',
    borderWidth: 1,
    borderColor: '#1B4D3E',
  },
  clearText: { color: '#1B4D3E', fontWeight: '700', fontSize: 13 },
  pad: {
    height: 160,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#1B4D3E',
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
});
