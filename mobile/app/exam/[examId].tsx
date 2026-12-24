import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  StyleSheet,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { apiClient } from '../../src/api/client';
import { useTheme } from '../../src/context/ThemeContext';

interface Question {
  id: number;
  question_text: string;
  question_type: 'mcq' | 'written';
  marks: number;
  options?: { id: number; option_text: string }[];
}

export default function TakeExamScreen() {
  const { examId } = useLocalSearchParams<{ examId: string }>();
  const router = useRouter();
  const { colors } = useTheme();

  const [examTitle, setExamTitle] = useState('Online Exam');
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<number, { selected_option_id?: number; written_answer?: string }>>({});
  const [remainingSecs, setRemainingSecs] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ obtained_marks: number; total_marks: number; status: string } | null>(null);

  useEffect(() => {
    if (!examId) return;
    apiClient
      .get(`/student/exams/${examId}/start`)
      .then(({ data }) => {
        setExamTitle(data?.exam?.title || 'Online Exam');
        setQuestions(data?.questions || data?.exam?.questions || []);
        setRemainingSecs((data?.exam?.duration_minutes || 30) * 60);
      })
      .catch((err) => {
        Alert.alert('Exam Unavailable', err.response?.data?.message || 'Cannot start this exam.');
        router.back();
      })
      .finally(() => setLoading(false));
  }, [examId, router]);

  useEffect(() => {
    if (loading || result || remainingSecs <= 0) return;
    const id = setInterval(() => {
      setRemainingSecs((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [loading, result, remainingSecs]);

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const formatted = questions.map((q) => ({
        question_id: q.id,
        selected_option_id: answers[q.id]?.selected_option_id ?? null,
        written_answer: answers[q.id]?.written_answer ?? null,
      }));
      const { data } = await apiClient.post(`/student/exams/${examId}/submit`, {
        answers: formatted,
      });
      setResult({
        obtained_marks: Number(data?.submission?.obtained_marks ?? data?.obtained_marks ?? 0),
        total_marks: Number(data?.submission?.total_marks ?? data?.total_marks ?? 0),
        status: data?.submission?.status || 'submitted',
      });
    } catch (err: any) {
      Alert.alert('Submit Failed', err.response?.data?.message || 'Could not submit exam.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (result) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg, padding: 24, gap: 12 }]}>
        <Text style={[styles.resultTitle, { color: colors.text }]}>Exam Submitted!</Text>
        <Text style={{ fontSize: 34, fontWeight: '900', color: colors.emerald }}>
          {result.obtained_marks} / {result.total_marks}
        </Text>
        <Text style={{ color: colors.textMuted, textTransform: 'capitalize' }}>
          Status: {result.status}
        </Text>
        <TouchableOpacity
          onPress={() => router.back()}
          style={[styles.submitBtn, { backgroundColor: colors.primary, width: '100%' }]}
        >
          <Text style={styles.submitText}>Back to Exams</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const mins = Math.floor(remainingSecs / 60);
  const secs = remainingSecs % 60;

  return (
    <View style={[styles.wrap, { backgroundColor: colors.bg }]}>
      <View style={[styles.topBar, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <Text style={[styles.examHeading, { color: colors.text }]} numberOfLines={1}>
          {examTitle}
        </Text>
        <View style={[styles.timerPill, { backgroundColor: colors.roseSoft }]}>
          <Text style={{ color: colors.rose, fontWeight: '900', fontVariant: ['tabular-nums'] }}>
            {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {questions.map((q, idx) => (
          <View key={q.id} style={[styles.qCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.qText, { color: colors.text }]}>
              {idx + 1}. {q.question_text} ({q.marks}m)
            </Text>

            {q.question_type === 'mcq' && Array.isArray(q.options) ? (
              <View style={{ gap: 8 }}>
                {q.options.map((opt) => {
                  const selected = answers[q.id]?.selected_option_id === opt.id;
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      onPress={() =>
                        setAnswers((prev) => ({ ...prev, [q.id]: { selected_option_id: opt.id } }))
                      }
                      style={[
                        styles.optBtn,
                        {
                          borderColor: selected ? colors.primary : colors.border,
                          backgroundColor: selected ? colors.primarySoft : colors.surfaceMuted,
                        },
                      ]}
                    >
                      <Text style={{ color: selected ? colors.primary : colors.text, fontWeight: '700', fontSize: 13.5 }}>
                        {opt.option_text}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : (
              <TextInput
                value={answers[q.id]?.written_answer || ''}
                onChangeText={(txt) =>
                  setAnswers((prev) => ({ ...prev, [q.id]: { written_answer: txt } }))
                }
                placeholder="Write your answer here..."
                placeholderTextColor={colors.textMuted}
                multiline
                style={[
                  styles.writtenInput,
                  { color: colors.text, backgroundColor: colors.surfaceMuted, borderColor: colors.border },
                ]}
              />
            )}
          </View>
        ))}

        <TouchableOpacity
          disabled={submitting}
          onPress={() =>
            Alert.alert('Submit Exam?', 'Are you sure you want to submit your answers?', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Submit', onPress: handleSubmit },
            ])
          }
          style={[styles.submitBtn, { backgroundColor: colors.emerald }]}
        >
          {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>Submit Exam</Text>}
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderBottomWidth: 1,
    gap: 10,
  },
  examHeading: { fontSize: 15, fontWeight: '800', flex: 1 },
  timerPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  body: { padding: 16, gap: 14, paddingBottom: 40 },
  qCard: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  qText: { fontSize: 14.5, fontWeight: '800', lineHeight: 21 },
  optBtn: { padding: 12, borderRadius: 11, borderWidth: 1.5 },
  writtenInput: {
    minHeight: 80,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    fontSize: 13.5,
    textAlignVertical: 'top',
  },
  submitBtn: { height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  submitText: { color: '#fff', fontSize: 15, fontWeight: '900' },
  resultTitle: { fontSize: 22, fontWeight: '900' },
});
