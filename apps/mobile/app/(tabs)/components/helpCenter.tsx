import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Linking, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/hooks/useThemeContext';
import { Router } from '@/services/router';
import PageContainer from '@/components/Containers';
import { useUserContext } from '@/hooks/useAppContext';
import ChatWootWidget from '@chatwoot/react-native-widget';
import { StatusBar } from 'expo-status-bar';

export default function HelpCenter() {
  const [visible, setVisible] = useState(false);
  const { theme } = useTheme();
  const isDark = theme === true;
  const { user } = useUserContext();
  const name = `${user?.firstname} ${user?.lastname}`;
  const email = user?.email ?? '';

  const faqItems = [
    {
      question: "How do I join a contest?",
      answer: "Navigate to the Arena tab, browse available contests, and tap 'Join'. Ensure you have enough balance in your wallet if it's a paid contest."
    },
    {
      question: "How do withdrawals work?",
      answer: "Go to your Wallet, select 'Withdraw', and enter the amount. Withdrawals are processed to your linked bank account within 1-2 business days."
    },
    {
      question: "What happens in a dispute?",
      answer: "If you disagree with a contest outcome, you can raise a dispute in the contest details page. Our moderation team will review evidence from both parties."
    }
  ];

  const supportOptions = [
    {
      title: "Live Chat",
      description: "Chat with our support team instantly",
      icon: "chatbubbles-outline" as const,
      action: () => setVisible(true),
    },
    {
      title: "Email Support",
      description: "Send us an email for detailed inquiries",
      icon: "mail-outline" as const,
      action: () => Linking.openURL("mailto:mail@skillgap.co"),
    },
    {
      title: "Terms & Conditions",
      description: "Read our platform rules and guidelines",
      icon: "document-text-outline" as const,
      action: () => Linking.openURL("https://skillgap.co/terms"),
    }
  ];

  return (
    <PageContainer backgroundColor={isDark ? '#141414' : '#FAFAFA'}>
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => Router.back()} style={styles.backButton}>
            <Ionicons name="chevron-back" size={24} color={isDark ? "#fff" : "#020B12"} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#020B12' }]}>
            Help Center
          </Text>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: isDark ? '#fff' : '#020B12' }]}>
              Contact Us
            </Text>
            <View style={styles.optionsGrid}>
              {supportOptions.map((option, index) => (
                <TouchableOpacity
                  key={index}
                  style={[
                    styles.optionCard,
                    { backgroundColor: isDark ? '#222222' : '#FFFFFF' }
                  ]}
                  onPress={option.action}
                  activeOpacity={0.7}
                >
                  <View style={[styles.iconContainer, { backgroundColor: isDark ? '#333333' : '#F0F5FF' }]}>
                    <Ionicons name={option.icon} size={24} color={isDark ? "#fff" : "#0A50E4"} />
                  </View>
                  <View style={styles.optionTextContainer}>
                    <Text style={[styles.optionTitle, { color: isDark ? '#fff' : '#020B12' }]}>{option.title}</Text>
                    <Text style={[styles.optionDescription, { color: isDark ? '#A0A0A0' : '#666666' }]}>{option.description}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={isDark ? "#555" : "#CCC"} />
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: isDark ? '#fff' : '#020B12' }]}>
              Frequently Asked Questions
            </Text>
            <View style={styles.faqList}>
              {faqItems.map((faq, index) => (
                <View 
                  key={index} 
                  style={[
                    styles.faqItem,
                    { borderBottomColor: isDark ? '#333' : '#EAEAEA' },
                    index === faqItems.length - 1 && { borderBottomWidth: 0 }
                  ]}
                >
                  <Text style={[styles.faqQuestion, { color: isDark ? '#fff' : '#020B12' }]}>
                    {faq.question}
                  </Text>
                  <Text style={[styles.faqAnswer, { color: isDark ? '#A0A0A0' : '#666666' }]}>
                    {faq.answer}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </ScrollView>

        <ChatWootWidget
          websiteToken="v2rXs7ggS91ND1VwSGUDgQC4"
          baseUrl="https://chat.skillgap.co"
          user={{
            identifier: user?.id ?? '',
            name: name,
            email: email,
          }}
          isModalVisible={visible}
          closeModal={() => setVisible(false)}
        />
        {visible && Platform.OS === 'android' && <StatusBar hidden={true} />}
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
    marginBottom: 16,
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
  scrollContent: {
    paddingBottom: 40,
  },
  section: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 16,
  },
  optionsGrid: {
    gap: 12,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  optionTextContainer: {
    flex: 1,
    marginRight: 8,
  },
  optionTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  optionDescription: {
    fontSize: 13,
    lineHeight: 18,
  },
  faqList: {
    backgroundColor: 'transparent',
  },
  faqItem: {
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  faqQuestion: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 8,
  },
  faqAnswer: {
    fontSize: 14,
    lineHeight: 20,
  },
});
