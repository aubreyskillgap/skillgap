import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/hooks/useThemeContext';
import { Router } from '@/services/router';
import PageContainer from '@/components/Containers';

export default function ArenaAlertsScreen() {
  const { theme } = useTheme();
  const isDark = theme === true;

  return (
    <PageContainer backgroundColor={isDark ? '#141414' : '#FAFAFA'}>
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => Router.back()} style={styles.backButton}>
            <Ionicons name="chevron-back" size={24} color={isDark ? "#fff" : "#020B12"} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#020B12' }]}>
            Arena Alerts
          </Text>
        </View>

        <View style={styles.content}>
          <Text style={[styles.comingSoonText, { color: isDark ? '#fff' : '#020B12' }]}>
            Coming soon...
          </Text>
        </View>
      </View>
    </PageContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    minHeight: 40,
  },
  backButton: {
    position: 'absolute',
    left: 0,
    padding: 4,
    zIndex: 1,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  comingSoonText: {
    fontSize: 14,
    fontWeight: '500',
  },
});
