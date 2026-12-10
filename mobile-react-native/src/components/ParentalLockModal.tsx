import React, { useState } from 'react';
import {
  BackHandler,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { grantAppExtension, verifyParentPin } from '../storage/parentPinStorage';
import { useTheme } from '../theme/ThemeContext';
import { getAppBrand } from '../utils/appIcons';

interface ParentalLockModalProps {
  visible: boolean;
  appName: string;
  packageName: string;
  usedMins: number;
  limitMins: number;
  onClose: () => void;
  onUnlocked: (extraMins: number) => void;
}

export function ParentalLockModal({
  visible,
  appName,
  packageName,
  usedMins,
  limitMins,
  onClose,
  onUnlocked,
}: ParentalLockModalProps) {
  const { colors, isDark } = useTheme();
  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const brand = getAppBrand(packageName, appName);

  const handleKeyPress = (num: string) => {
    if (pin.length < 4) {
      const nextPin = pin + num;
      setPin(nextPin);
      setErrorMsg(null);
      if (nextPin.length === 4) {
        void checkPin(nextPin);
      }
    }
  };

  const handleDelete = () => {
    if (pin.length > 0) {
      setPin(pin.slice(0, -1));
      setErrorMsg(null);
    }
  };

  const checkPin = async (inputPin: string) => {
    const isValid = await verifyParentPin(inputPin);
    if (isValid) {
      await grantAppExtension(packageName, 15);
      setSuccessMsg('Correct Parent PIN! +15 Minutes Granted');
      setTimeout(() => {
        setPin('');
        setSuccessMsg(null);
        onUnlocked(15);
      }, 1000);
    } else {
      setErrorMsg('Incorrect Parent PIN. Try again.');
      setPin('');
    }
  };

  const handleExitApp = () => {
    setPin('');
    setErrorMsg(null);
    onClose();
    // Return to home screen or close
    try {
      BackHandler.exitApp();
    } catch {
      // Fallback
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={handleExitApp}
    >
      <View style={[styles.container, { backgroundColor: colors.bg }]}>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {/* Header Badge */}
          <View style={styles.lockBadgeRow}>
            <View style={styles.lockIconCircle}>
              <Text style={styles.lockEmoji}>🔒</Text>
            </View>
            <View style={styles.parentTag}>
              <Text style={styles.parentTagText}>PARENTAL LOCK ACTIVE</Text>
            </View>
          </View>

          {/* App Brand Header */}
          <View style={styles.appHeaderRow}>
            <View style={[styles.appLogoBox, { backgroundColor: brand.bg }]}>
              <Text style={[styles.appLogoText, { color: brand.color }]}>{brand.symbol}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.appTitle, { color: colors.textPrimary }]}>{appName}</Text>
              <Text style={[styles.appLimitText, { color: colors.textSecondary }]}>
                Daily Limit Reached ({usedMins}m / {limitMins}m)
              </Text>
            </View>
          </View>

          {/* Description Body */}
          <Text style={[styles.bodyNotice, { color: colors.textSecondary }]}>
            This application is locked by Parent Control. Only a parent can unlock or grant extra time using the 4-Digit Parent PIN.
          </Text>

          {/* PIN Indicators */}
          <View style={styles.pinIndicatorsRow}>
            {[0, 1, 2, 3].map((idx) => {
              const isFilled = pin.length > idx;
              return (
                <View
                  key={idx}
                  style={[
                    styles.pinDot,
                    {
                      borderColor: colors.accent,
                      backgroundColor: isFilled ? colors.accent : 'transparent',
                    },
                  ]}
                />
              );
            })}
          </View>

          {/* Feedback messages */}
          {errorMsg ? <Text style={[styles.errorText, { color: colors.accentRed }]}>{errorMsg}</Text> : null}
          {successMsg ? <Text style={[styles.successText, { color: colors.accentGreen }]}>{successMsg}</Text> : null}

          {/* Number Keypad */}
          <View style={styles.keypadGrid}>
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].map((key) => {
              const isSpecial = key === 'C' || key === '⌫';
              return (
                <TouchableOpacity
                  key={key}
                  style={[
                    styles.keyBtn,
                    {
                      backgroundColor: isSpecial
                        ? isDark ? '#334155' : '#e5e7eb'
                        : isDark ? '#1e293b' : '#f8fafc',
                      borderColor: colors.border,
                    },
                  ]}
                  onPress={() => {
                    if (key === 'C') setPin('');
                    else if (key === '⌫') handleDelete();
                    else handleKeyPress(key);
                  }}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.keyText,
                      { color: isSpecial ? colors.textSecondary : colors.textPrimary },
                    ]}
                  >
                    {key}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Exit / Close Button */}
          <TouchableOpacity
            style={[styles.exitBtn, { backgroundColor: isDark ? 'rgba(248,113,113,0.15)' : '#ffe6eb' }]}
            onPress={handleExitApp}
            activeOpacity={0.8}
          >
            <Text style={[styles.exitBtnText, { color: colors.accentRed }]}>Close & Exit App</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 30,
  },
  card: {
    borderRadius: 28,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1,
    shadowRadius: 24,
    elevation: 6,
    borderWidth: 1,
    alignItems: 'center',
  },
  lockBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  lockIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#ffe6eb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockEmoji: { fontSize: 18 },
  parentTag: {
    backgroundColor: '#ffe6eb',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  parentTagText: { color: '#ff2d55', fontSize: 10, fontWeight: '900', letterSpacing: 0.6 },
  appHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    width: '100%',
    marginBottom: 12,
  },
  appLogoBox: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appLogoText: { fontSize: 20, fontWeight: '900' },
  appTitle: { fontSize: 20, fontWeight: '900', letterSpacing: -0.5 },
  appLimitText: { fontSize: 12, fontWeight: '700', marginTop: 2 },
  bodyNotice: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    marginVertical: 10,
  },
  pinIndicatorsRow: {
    flexDirection: 'row',
    gap: 16,
    marginVertical: 14,
  },
  pinDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
  },
  errorText: { fontSize: 12, fontWeight: '800', marginBottom: 8 },
  successText: { fontSize: 12, fontWeight: '800', marginBottom: 8 },
  keypadGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'center',
    width: '100%',
    marginVertical: 12,
  },
  keyBtn: {
    width: '28%',
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  keyText: { fontSize: 20, fontWeight: '800' },
  exitBtn: {
    width: '100%',
    borderRadius: 18,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 10,
  },
  exitBtnText: { fontWeight: '800', fontSize: 14 },
});
