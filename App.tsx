import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { Session } from "@supabase/supabase-js";

import { supabase } from "./src/lib/supabase";

type Bathroom = {
  id: string;
  name: string;
  location: string | null;
  created_at: string;
};

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);

  useEffect(() => {
    let isMounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (isMounted) {
        setSession(data.session);
        setLoadingSession(false);
      }
    });

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      setLoadingSession(false);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  if (loadingSession) {
    return (
      <SafeAreaView style={styles.centeredScreen}>
        <ActivityIndicator size="large" color="#0f766e" />
        <Text style={styles.mutedText}>Checking session...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        behavior={Platform.select({ ios: "padding", android: undefined })}
        style={styles.flex}
      >
        {session ? <BathroomDashboard session={session} /> : <AuthCard />}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function AuthCard() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function signIn() {
    setBusy(true);
    setMessage(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);

    if (error) {
      setMessage(error.message);
      return;
    }

    setMessage("Signed in successfully.");
  }

  async function signUp() {
    setBusy(true);
    setMessage(null);
    const { error } = await supabase.auth.signUp({ email, password });
    setBusy(false);

    if (error) {
      setMessage(error.message);
      return;
    }

    setMessage("Account created. Check your email to confirm if required.");
  }

  return (
    <View style={styles.card}>
      <Text style={styles.eyebrow}>BathroomApp</Text>
      <Text style={styles.heading}>Team accounts and bathroom tracking</Text>
      <Text style={styles.copy}>Use email auth with Supabase to continue.</Text>

      <TextInput
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        style={styles.input}
        placeholder="Email"
        placeholderTextColor="#6b7280"
      />
      <TextInput
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        style={styles.input}
        placeholder="Password"
        placeholderTextColor="#6b7280"
      />

      <View style={styles.row}>
        <Pressable style={[styles.button, styles.secondaryButton]} onPress={signUp} disabled={busy}>
          <Text style={styles.secondaryButtonText}>{busy ? "Working..." : "Sign Up"}</Text>
        </Pressable>
        <Pressable style={styles.button} onPress={signIn} disabled={busy}>
          <Text style={styles.buttonText}>{busy ? "Working..." : "Sign In"}</Text>
        </Pressable>
      </View>

      {message ? <Text style={styles.feedback}>{message}</Text> : null}
    </View>
  );
}

function BathroomDashboard({ session }: { session: Session }) {
  const [bathrooms, setBathrooms] = useState<Bathroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const userEmail = useMemo(() => session.user.email || "Unknown user", [session.user.email]);

  async function loadBathrooms() {
    setLoading(true);
    setErrorMessage(null);

    const { data, error } = await supabase
      .from("bathrooms")
      .select("id, name, location, created_at")
      .order("created_at", { ascending: false });

    if (error) {
      setErrorMessage(error.message);
      setLoading(false);
      return;
    }

    setBathrooms(data || []);
    setLoading(false);
  }

  useEffect(() => {
    loadBathrooms();
  }, []);

  async function addBathroom() {
    const cleanName = name.trim();
    const cleanLocation = location.trim();

    if (!cleanName) {
      setErrorMessage("Bathroom name is required.");
      return;
    }

    setSaving(true);
    setErrorMessage(null);

    const { error } = await supabase.from("bathrooms").insert({
      name: cleanName,
      location: cleanLocation || null,
      owner_id: session.user.id
    });

    setSaving(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setName("");
    setLocation("");
    await loadBathrooms();
  }

  async function signOut() {
    await supabase.auth.signOut();
  }

  return (
    <View style={styles.flex}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.eyebrow}>Signed in as</Text>
          <Text style={styles.user}>{userEmail}</Text>
        </View>
        <Pressable style={styles.signOutButton} onPress={signOut}>
          <Text style={styles.signOutText}>Sign Out</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.heading}>Add Bathroom</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          style={styles.input}
          placeholder="Bathroom name"
          placeholderTextColor="#6b7280"
        />
        <TextInput
          value={location}
          onChangeText={setLocation}
          style={styles.input}
          placeholder="Location (optional)"
          placeholderTextColor="#6b7280"
        />

        <Pressable style={styles.button} onPress={addBathroom} disabled={saving}>
          <Text style={styles.buttonText}>{saving ? "Saving..." : "Add Bathroom"}</Text>
        </Pressable>
      </View>

      <View style={[styles.card, styles.listCard]}>
        <Text style={styles.heading}>Bathrooms</Text>

        {loading ? <ActivityIndicator color="#0f766e" /> : null}
        {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

        <FlatList
          data={bathrooms}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={!loading ? <Text style={styles.mutedText}>No bathrooms yet.</Text> : null}
          renderItem={({ item }) => (
            <View style={styles.listItem}>
              <Text style={styles.itemTitle}>{item.name}</Text>
              {item.location ? <Text style={styles.itemMeta}>{item.location}</Text> : null}
            </View>
          )}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1
  },
  screen: {
    flex: 1,
    backgroundColor: "#f3f5ef"
  },
  centeredScreen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f3f5ef",
    gap: 10
  },
  card: {
    backgroundColor: "#ffffff",
    marginHorizontal: 16,
    marginTop: 14,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: "#d8dfd4"
  },
  listCard: {
    flex: 1,
    marginBottom: 16
  },
  eyebrow: {
    fontSize: 12,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: "#556267",
    fontWeight: "700"
  },
  heading: {
    fontSize: 22,
    color: "#172026",
    fontWeight: "700",
    marginBottom: 6
  },
  copy: {
    color: "#46535a",
    marginBottom: 12
  },
  input: {
    borderWidth: 1,
    borderColor: "#cfd8d1",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 10,
    fontSize: 16,
    color: "#111827",
    backgroundColor: "#f8faf7"
  },
  row: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12
  },
  button: {
    backgroundColor: "#0f766e",
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    flex: 1
  },
  buttonText: {
    color: "#ffffff",
    fontWeight: "700",
    fontSize: 15
  },
  secondaryButton: {
    backgroundColor: "#dfe9e6"
  },
  secondaryButtonText: {
    color: "#1f3b37",
    fontWeight: "700",
    fontSize: 15
  },
  feedback: {
    marginTop: 10,
    color: "#334155"
  },
  errorText: {
    marginTop: 8,
    marginBottom: 8,
    color: "#b42318"
  },
  mutedText: {
    color: "#6b7280"
  },
  headerRow: {
    marginTop: 14,
    marginHorizontal: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center"
  },
  user: {
    marginTop: 2,
    fontWeight: "700",
    color: "#1f2937"
  },
  signOutButton: {
    borderWidth: 1,
    borderColor: "#0f766e",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  signOutText: {
    color: "#0f766e",
    fontWeight: "700"
  },
  listContent: {
    gap: 10,
    paddingTop: 10,
    paddingBottom: 10
  },
  listItem: {
    borderWidth: 1,
    borderColor: "#d7dfd7",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "#fbfcfa"
  },
  itemTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1f2937"
  },
  itemMeta: {
    marginTop: 3,
    color: "#4b5563"
  }
});
