import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Alert,
  StyleSheet,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { apiClient } from '../../src/api/client';
import { useTheme } from '../../src/context/ThemeContext';

interface Topic {
  id: number;
  title: string;
  type: 'theory' | 'practice';
}

interface ChatMsg {
  id?: number;
  role: 'user' | 'assistant';
  content: string;
}

export default function NexPilotScreen() {
  const { courseId } = useLocalSearchParams<{ courseId: string }>();
  const { colors } = useTheme();

  const [pilotTitle, setPilotTitle] = useState('NexPilot AI');
  const [topics, setTopics] = useState<Topic[]>([]);
  const [selectedTopic, setSelectedTopic] = useState<Topic | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!courseId) return;
    apiClient
      .get(`/student/nexpilot/courses/${courseId}`)
      .then(({ data }) => {
        setPilotTitle(data?.pilot?.title || 'NexPilot AI Tutor');
        const all: Topic[] = [...(data?.theory_topics || []), ...(data?.practice_topics || [])];
        setTopics(all);
        if (all.length > 0) setSelectedTopic(all[0]);
      })
      .catch((err) => {
        Alert.alert('NexPilot Unavailable', err.response?.data?.message || 'NexPilot AI is not unlocked for this course.');
      })
      .finally(() => setLoading(false));
  }, [courseId]);

  useEffect(() => {
    if (!selectedTopic) return;
    apiClient
      .get(`/student/nexpilot/topics/${selectedTopic.id}/history`)
      .then(({ data }) => {
        setMessages(data?.messages || []);
      })
      .catch(() => setMessages([]));
  }, [selectedTopic]);

  const handleSend = async () => {
    if (!selectedTopic || !input.trim() || sending) return;
    const prompt = input.trim();
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', content: prompt }]);
    setSending(true);
    try {
      const { data } = await apiClient.post(`/student/nexpilot/topics/${selectedTopic.id}/chat`, {
        message: prompt,
      });
      const reply = data?.reply || data?.assistant_message?.content || data?.message || 'Answered!';
      setMessages((prev) => [...prev, { role: 'assistant', content: reply }]);
    } catch (err: any) {
      Alert.alert('AI Error', err.response?.data?.message || 'Could not reach NexPilot AI.');
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.indigo} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.wrap, { backgroundColor: colors.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <View style={[styles.topicBar, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <Text style={[styles.pilotTitle, { color: colors.text }]}>✨ {pilotTitle}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {topics.map((t) => {
            const active = selectedTopic?.id === t.id;
            return (
              <TouchableOpacity
                key={t.id}
                onPress={() => setSelectedTopic(t)}
                style={[
                  styles.topicPill,
                  { backgroundColor: active ? colors.indigo : colors.surfaceMuted },
                ]}
              >
                <Text style={{ color: active ? '#fff' : colors.text, fontSize: 12, fontWeight: '700' }}>
                  {t.title}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={styles.chatBody}>
        {messages.length === 0 ? (
          <Text style={{ color: colors.textMuted, textAlign: 'center', marginTop: 40 }}>
            Ask NexPilot anything about {selectedTopic?.title || 'this course'}!
          </Text>
        ) : (
          messages.map((m, i) => (
            <View
              key={i}
              style={[
                styles.bubble,
                m.role === 'user'
                  ? { alignSelf: 'flex-end', backgroundColor: colors.primary }
                  : { alignSelf: 'flex-start', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
              ]}
            >
              <Text style={{ color: m.role === 'user' ? '#fff' : colors.text, fontSize: 13.5, lineHeight: 20 }}>
                {m.content}
              </Text>
            </View>
          ))
        )}
        {sending && <ActivityIndicator color={colors.indigo} style={{ marginTop: 8 }} />}
      </ScrollView>

      <View style={[styles.inputBar, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Ask your doubt..."
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceMuted }]}
        />
        <TouchableOpacity
          disabled={sending || !input.trim()}
          onPress={handleSend}
          style={[styles.sendBtn, { backgroundColor: colors.indigo }]}
        >
          <Ionicons name="send" size={17} color="#fff" />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topicBar: { padding: 14, gap: 10, borderBottomWidth: 1 },
  pilotTitle: { fontSize: 15.5, fontWeight: '900' },
  topicPill: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  chatBody: { padding: 14, gap: 10, paddingBottom: 24 },
  bubble: { maxWidth: '85%', padding: 12, borderRadius: 16 },
  inputBar: { flexDirection: 'row', gap: 8, padding: 12, paddingBottom: 24, borderTopWidth: 1 },
  input: { flex: 1, height: 44, borderRadius: 12, paddingHorizontal: 14, fontSize: 14 },
  sendBtn: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
