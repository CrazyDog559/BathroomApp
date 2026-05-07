import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Linking,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { Session } from "@supabase/supabase-js";
import * as Location from "expo-location";
// MapView loaded conditionally

import { supabase } from "./src/lib/supabase";

// Conditionally import MapView only on native platforms
let MapView: any = null;
let Marker: any = null;
if (Platform.OS !== "web") {
  try {
    const maps = require("react-native-maps");
    MapView = maps.default;
    Marker = maps.Marker;
  } catch (e) {
    console.warn("react-native-maps not available");
  }
}

type Bathroom = {
  id: string;
  name: string;
  location: string | null;
  latitude: number | null;
  longitude: number | null;
  is_public: boolean;
  created_at: string;
};

type Coordinates = {
  latitude: number;
  longitude: number;
};

function getDistanceKm(from: Coordinates | null, to: Coordinates | null) {
  if (!from || !to) {
    return null;
  }

  const earthRadiusKm = 6371;
  const deltaLatitude = ((to.latitude - from.latitude) * Math.PI) / 180;
  const deltaLongitude = ((to.longitude - from.longitude) * Math.PI) / 180;
  const originLatitude = (from.latitude * Math.PI) / 180;
  const targetLatitude = (to.latitude * Math.PI) / 180;

  const a =
    Math.sin(deltaLatitude / 2) * Math.sin(deltaLatitude / 2) +
    Math.sin(deltaLongitude / 2) * Math.sin(deltaLongitude / 2) * Math.cos(originLatitude) * Math.cos(targetLatitude);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return earthRadiusKm * c;
}

function formatDistance(distanceKm: number | null) {
  if (distanceKm === null) {
    return "Distance unavailable";
  }

  if (distanceKm < 1) {
    return `${Math.round(distanceKm * 1000)} m away`;
  }

  return `${distanceKm.toFixed(1)} km away`;
}

function buildMapsQuery(bathroom: Bathroom) {
  if (bathroom.latitude != null && bathroom.longitude != null) {
    return `${bathroom.latitude},${bathroom.longitude}`;
  }

  const parts = [bathroom.name, bathroom.location].filter(Boolean);
  return parts.join(", ");
}

function openBathroomInMaps(bathroom: Bathroom) {
  const query = buildMapsQuery(bathroom);
  const url = Platform.OS === "web"
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

  if (Platform.OS === "web" && typeof window !== "undefined") {
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }

  Linking.openURL(url).catch(() => undefined);
}

const PUBLIC_BATHROOMS_FALLBACK: Bathroom[] = [
  {
    id: "public-central-park",
    name: "Central Park",
    location: "Manhattan, NY",
    latitude: 40.7829,
    longitude: -73.9654,
    is_public: true,
    created_at: new Date(0).toISOString()
  },
  {
    id: "public-times-square",
    name: "Times Square",
    location: "Midtown, NY",
    latitude: 40.758,
    longitude: -73.9855,
    is_public: true,
    created_at: new Date(0).toISOString()
  },
  {
    id: "public-grand-central",
    name: "Grand Central Terminal",
    location: "Midtown, NY",
    latitude: 40.7527,
    longitude: -73.9772,
    is_public: true,
    created_at: new Date(0).toISOString()
  },
  {
    id: "public-union-station",
    name: "Union Station",
    location: "Downtown, DC",
    latitude: 38.8968,
    longitude: -77.0067,
    is_public: true,
    created_at: new Date(0).toISOString()
  },
  {
    id: "public-fishermans-wharf",
    name: "Fisherman's Wharf",
    location: "San Francisco, CA",
    latitude: 37.8087,
    longitude: -122.4098,
    is_public: true,
    created_at: new Date(0).toISOString()
  }
];

function isMissingBathroomsTableError(message: string | null | undefined) {
  return Boolean(message && (message.includes("public.bathrooms") || message.includes("bathrooms") && message.includes("schema cache")));
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [activeTab, setActiveTab] = useState<"dashboard" | "map">("dashboard");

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
        {session ? (
          <>
            {activeTab === "dashboard" ? (
              <BathroomDashboard session={session} onShowMap={() => setActiveTab("map")} />
            ) : (
              <BathroomMap session={session} onShowDashboard={() => setActiveTab("dashboard")} />
            )}
          </>
        ) : (
          <AuthCard />
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function AuthCard() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);

  async function signInWithEmail() {
    if (!email.trim() || !password.trim()) {
      setMessage("Please enter both email and password.");
      return;
    }

    setBusy(true);
    setMessage(null);

    const action = isSignUp ? "signUp" : "signInWithPassword";
    const { error } = await supabase.auth[action]({
      email: email.trim(),
      password
    });

    setBusy(false);

    if (error) {
      setMessage(error.message);
      return;
    }

    if (isSignUp) {
      setMessage("Account created! You should now be signed in.");
    } else {
      setMessage("Signing in...");
    }
  }

  async function signInWithGoogle() {
    setBusy(true);
    setMessage(null);

    const redirectTo =
      Platform.OS === "web" && typeof window !== "undefined" ? `${window.location.origin}` : undefined;

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo
      }
    });

    setBusy(false);

    if (error) {
      setMessage(error.message);
      return;
    }

    if (Platform.OS === "web") {
      setMessage("Continuing to Google sign-in...");
    } else {
      setMessage("Google auth opened. Complete sign-in in your browser.");
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.eyebrow}>BathroomApp</Text>
      <Text style={styles.heading}>Team accounts and bathroom tracking</Text>

      <Text style={styles.copy}>{isSignUp ? "Create an account" : "Sign in to your account"}</Text>

      <TextInput
        value={email}
        onChangeText={setEmail}
        style={styles.input}
        placeholder="Email address"
        placeholderTextColor="#6b7280"
        editable={!busy}
        keyboardType="email-address"
        autoCapitalize="none"
      />

      <TextInput
        value={password}
        onChangeText={setPassword}
        style={styles.input}
        placeholder="Password"
        placeholderTextColor="#6b7280"
        secureTextEntry
        editable={!busy}
      />

      <Pressable style={styles.button} onPress={signInWithEmail} disabled={busy}>
        <Text style={styles.buttonText}>
          {busy ? "Loading..." : isSignUp ? "Create Account" : "Sign In"}
        </Text>
      </Pressable>

      <Pressable onPress={() => {
        setIsSignUp(!isSignUp);
        setMessage(null);
      }} disabled={busy}>
        <Text style={styles.toggleText}>
          {isSignUp ? "Already have an account? Sign in" : "Don't have an account? Sign up"}
        </Text>
      </Pressable>

      <View style={styles.divider} />

      <Text style={[styles.copy, { marginBottom: 12 }]}>Or continue with Google</Text>

      <Pressable style={styles.button} onPress={signInWithGoogle} disabled={busy}>
        <Text style={styles.buttonText}>{busy ? "Connecting..." : "Continue with Google"}</Text>
      </Pressable>

      {message ? <Text style={styles.feedback}>{message}</Text> : null}
    </View>
  );
}

function BathroomDashboard({ session, onShowMap }: { session: Session; onShowMap: () => void }) {
  const [bathrooms, setBathrooms] = useState<Bathroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [gettingCurrentLocation, setGettingCurrentLocation] = useState(false);
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const userEmail = useMemo(() => session.user.email || "Unknown user", [session.user.email]);

  async function loadBathrooms() {
    setLoading(true);
    setErrorMessage(null);

    const { data, error } = await supabase
      .from("bathrooms")
      .select("id, name, location, latitude, longitude, is_public, created_at")
      .order("created_at", { ascending: false });

    if (error) {
      if (isMissingBathroomsTableError(error.message)) {
        setBathrooms(PUBLIC_BATHROOMS_FALLBACK);
        setErrorMessage("Bathroom storage is not initialized yet. Showing built-in public bathrooms.");
      } else {
        setErrorMessage(error.message);
      }
      setLoading(false);
      return;
    }

    setBathrooms(data || []);
    setLoading(false);
  }

  useEffect(() => {
    loadBathrooms();
  }, []);

  async function useCurrentLocation() {
    setGettingCurrentLocation(true);
    setErrorMessage(null);

    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setLatitude(position.coords.latitude.toFixed(6));
          setLongitude(position.coords.longitude.toFixed(6));
          setLocation("Current location");
          setGettingCurrentLocation(false);
        },
        async () => {
          try {
            const response = await fetch("https://ipapi.co/json/");
            const data = await response.json();
            if (typeof data.latitude === "number" && typeof data.longitude === "number") {
              setLatitude(Number(data.latitude).toFixed(6));
              setLongitude(Number(data.longitude).toFixed(6));
              setLocation("Current location");
              setGettingCurrentLocation(false);
              return;
            }
          } catch (fallbackError) {
            // ignore and fall through
          }

          setErrorMessage("Could not get your current location.");
          setGettingCurrentLocation(false);
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
      return;
    }

    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setErrorMessage("Location permission is needed to use current location.");
        setGettingCurrentLocation(false);
        return;
      }

      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setLatitude(position.coords.latitude.toFixed(6));
      setLongitude(position.coords.longitude.toFixed(6));
      setLocation("Current location");
    } catch (error) {
      setErrorMessage("Could not get your current location.");
    }

    setGettingCurrentLocation(false);
  }

  async function addBathroom() {
    const cleanName = name.trim();
    const cleanLocation = location.trim();

    if (!cleanName) {
      setErrorMessage("Bathroom name is required.");
      return;
    }

    const lat = latitude ? parseFloat(latitude) : null;
    const lng = longitude ? parseFloat(longitude) : null;

    if ((latitude && isNaN(lat!)) || (longitude && isNaN(lng!))) {
      setErrorMessage("Latitude and longitude must be valid numbers.");
      return;
    }

    setSaving(true);
    setErrorMessage(null);

    const { error } = await supabase.from("bathrooms").insert({
      name: cleanName,
      location: cleanLocation || null,
      latitude: lat,
      longitude: lng,
      is_public: isPublic,
      owner_id: session.user.id
    });

    setSaving(false);

    if (error) {
      if (isMissingBathroomsTableError(error.message)) {
        setErrorMessage("Bathroom storage is not initialized yet. Create the bathrooms table in Supabase to add entries.");
      } else {
        setErrorMessage(error.message);
      }
      return;
    }

    setName("");
    setLocation("");
    setLatitude("");
    setLongitude("");
    setIsPublic(false);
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
        <View style={styles.headerButtons}>
          <Pressable style={styles.mapButton} onPress={onShowMap}>
            <Text style={styles.mapButtonText}>View Map</Text>
          </Pressable>
          <Pressable style={styles.signOutButton} onPress={signOut}>
            <Text style={styles.signOutText}>Sign Out</Text>
          </Pressable>
        </View>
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
        <Pressable style={styles.secondaryButton} onPress={useCurrentLocation} disabled={gettingCurrentLocation || saving}>
          <Text style={styles.secondaryButtonText}>{gettingCurrentLocation ? "Getting location..." : "Use current location"}</Text>
        </Pressable>
        <View style={styles.coordRow}>
          <TextInput
            value={latitude}
            onChangeText={setLatitude}
            style={[styles.input, styles.coordInput]}
            placeholder="Latitude"
            placeholderTextColor="#6b7280"
            keyboardType="decimal-pad"
          />
          <TextInput
            value={longitude}
            onChangeText={setLongitude}
            style={[styles.input, styles.coordInput]}
            placeholder="Longitude"
            placeholderTextColor="#6b7280"
            keyboardType="decimal-pad"
          />
        </View>

        <Pressable style={styles.checkboxRow} onPress={() => setIsPublic(!isPublic)}>
          <View style={[styles.checkbox, isPublic && styles.checkboxChecked]}>
            {isPublic ? <Text style={styles.checkboxText}>✓</Text> : null}
          </View>
          <Text style={styles.checkboxLabel}>Make this bathroom public</Text>
        </Pressable>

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
              <View style={styles.listItemHeader}>
                <Text style={styles.itemTitle}>{item.name}</Text>
                {item.is_public && <Text style={styles.publicBadge}>PUBLIC</Text>}
              </View>
              {item.location ? <Text style={styles.itemMeta}>{item.location}</Text> : null}
              {item.latitude && item.longitude ? (
                <Text style={styles.itemMeta}>
                  📍 {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)}
                </Text>
              ) : null}
              <Pressable style={styles.secondaryButton} onPress={() => openBathroomInMaps(item)}>
                <Text style={styles.secondaryButtonText}>Open in Maps</Text>
              </Pressable>
            </View>
          )}
        />
      </View>
    </View>
  );
}

function BathroomMap({ session, onShowDashboard }: { session: Session; onShowDashboard: () => void }) {
  return Platform.OS === "web" ? (
    <BathroomMapWeb session={session} onShowDashboard={onShowDashboard} />
  ) : (
    <BathroomMapNative session={session} onShowDashboard={onShowDashboard} />
  );
}

function BathroomMapWeb({ session, onShowDashboard }: { session: Session; onShowDashboard: () => void }) {
  const [bathrooms, setBathrooms] = useState<Bathroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [locationMessage, setLocationMessage] = useState<string | null>(null);
  const [currentLocation, setCurrentLocation] = useState<Coordinates | null>(null);
  const [selectedBathroom, setSelectedBathroom] = useState<Bathroom | null>(null);

  async function loadBathrooms() {
    setLoading(true);
    setErrorMessage(null);

    const { data, error } = await supabase
      .from("bathrooms")
      .select("id, name, location, latitude, longitude, is_public, created_at")
      .eq("is_public", true)
      .not("latitude", "is", null)
      .not("longitude", "is", null)
      .order("name", { ascending: true });

    if (error) {
      if (isMissingBathroomsTableError(error.message)) {
        setBathrooms(PUBLIC_BATHROOMS_FALLBACK);
        setErrorMessage("Bathroom storage is not initialized yet. Showing built-in public bathrooms.");
      } else {
        setErrorMessage(error.message);
      }
      setLoading(false);
      return;
    }

    setBathrooms(data || []);
    setLoading(false);
  }

  async function loadCurrentLocation() {
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setCurrentLocation({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude
          });
          setLocationMessage(null);
        },
        async () => {
          try {
            const response = await fetch("https://ipapi.co/json/");
            const data = await response.json();
            if (typeof data.latitude === "number" && typeof data.longitude === "number") {
              setCurrentLocation({
                latitude: data.latitude,
                longitude: data.longitude
              });
              setLocationMessage("Using approximate location from your IP address.");
              return;
            }
          } catch (fallbackError) {
            // ignore and fall through to the error message below
          }

          setLocationMessage("Browser location permission is needed to show where you are.");
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
      return;
    }

    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setLocationMessage("Location permission is needed to show where you are.");
        return;
      }

      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setCurrentLocation({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude
      });
      setLocationMessage(null);
    } catch (error) {
      setLocationMessage("Could not get your current location.");
    }
  }

  useEffect(() => {
    loadBathrooms();
    loadCurrentLocation();
  }, []);

  const bathroomsWithDistance = useMemo(() => {
    return [...bathrooms]
      .map((bathroom) => ({
        bathroom,
        distanceKm: getDistanceKm(currentLocation, bathroom.latitude && bathroom.longitude ? { latitude: bathroom.latitude, longitude: bathroom.longitude } : null)
      }))
      .sort((left, right) => (left.distanceKm ?? Number.MAX_VALUE) - (right.distanceKm ?? Number.MAX_VALUE));
  }, [bathrooms, currentLocation]);

  return (
    <View style={styles.mapContainer}>
      <View style={styles.mapHeader}>
        <Pressable style={styles.backButton} onPress={onShowDashboard}>
          <Text style={styles.backButtonText}>← Back</Text>
        </Pressable>
        <Text style={styles.heading}>Public Bathroom Map</Text>
        <Pressable style={styles.mapButton} onPress={loadCurrentLocation}>
          <Text style={styles.mapButtonText}>Refresh Location</Text>
        </Pressable>
      </View>

      <View style={styles.mapInfoPanel}>
        <Text style={styles.sectionTitle}>Your location</Text>
        {currentLocation ? (
          <Text style={styles.itemMeta}>
            📍 {currentLocation.latitude.toFixed(4)}, {currentLocation.longitude.toFixed(4)}
          </Text>
        ) : (
          <Text style={styles.mutedText}>{locationMessage || "Getting your current location..."}</Text>
        )}
        <Text style={styles.itemMeta}>{bathrooms.length} public bathrooms loaded</Text>
        {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}
      </View>

      <FlatList
        data={bathroomsWithDistance}
        keyExtractor={(entry) => entry.bathroom.id}
        contentContainerStyle={styles.mapListContent}
        ListEmptyComponent={!loading ? <Text style={styles.mutedText}>No public bathrooms with coordinates yet.</Text> : null}
        renderItem={({ item }) => (
          <Pressable style={styles.mapListItem} onPress={() => setSelectedBathroom(item.bathroom)}>
            <View style={styles.mapListItemContent}>
              <View style={styles.listItemHeader}>
                <Text style={styles.itemTitle}>{item.bathroom.name}</Text>
                <Text style={styles.publicBadge}>PUBLIC</Text>
              </View>
              {item.bathroom.location ? <Text style={styles.itemMeta}>{item.bathroom.location}</Text> : null}
              <Text style={styles.itemMeta}>{formatDistance(item.distanceKm)}</Text>
              <Pressable style={styles.secondaryButton} onPress={() => openBathroomInMaps(item.bathroom)}>
                <Text style={styles.secondaryButtonText}>Open in Maps</Text>
              </Pressable>
            </View>
          </Pressable>
        )}
      />

      {selectedBathroom && (
        <View style={styles.infoCard}>
          <Text style={styles.heading}>{selectedBathroom.name}</Text>
          {selectedBathroom.location && <Text style={styles.itemMeta}>{selectedBathroom.location}</Text>}
          <Text style={styles.itemMeta}>
            📍 {selectedBathroom.latitude?.toFixed(4)}, {selectedBathroom.longitude?.toFixed(4)}
          </Text>
          <Pressable style={styles.closeButton} onPress={() => setSelectedBathroom(null)}>
            <Text style={styles.closeButtonText}>Close</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

function BathroomMapNative({ session, onShowDashboard }: { session: Session; onShowDashboard: () => void }) {
  const [bathrooms, setBathrooms] = useState<Bathroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [locationLoading, setLocationLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [locationMessage, setLocationMessage] = useState<string | null>(null);
  const [currentLocation, setCurrentLocation] = useState<Coordinates | null>(null);
  const [selectedBathroom, setSelectedBathroom] = useState<Bathroom | null>(null);

  async function loadBathrooms() {
    setLoading(true);
    setErrorMessage(null);

    const { data, error } = await supabase
      .from("bathrooms")
      .select("id, name, location, latitude, longitude, is_public, created_at")
      .eq("is_public", true)
      .not("latitude", "is", null)
      .not("longitude", "is", null)
      .order("name", { ascending: true });

    if (error) {
      if (isMissingBathroomsTableError(error.message)) {
        setBathrooms(PUBLIC_BATHROOMS_FALLBACK);
        setErrorMessage("Bathroom storage is not initialized yet. Showing built-in public bathrooms.");
      } else {
        setErrorMessage(error.message);
      }
      setLoading(false);
      return;
    }

    setBathrooms(data || []);
    setLoading(false);
  }

  async function loadCurrentLocation() {
    setLocationLoading(true);

    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setLocationMessage("Location permission is needed to show where you are.");
        setLocationLoading(false);
        return;
      }

      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setCurrentLocation({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude
      });
      setLocationMessage(null);
    } catch (error) {
      setLocationMessage("Could not get your current location.");
    }

    setLocationLoading(false);
  }

  useEffect(() => {
    loadBathrooms();
    loadCurrentLocation();
  }, []);

  const initialRegion = currentLocation ?? {
    latitude: 40.7128,
    longitude: -74.006,
    latitudeDelta: 0.08,
    longitudeDelta: 0.08
  };

  const markerList = currentLocation ? [
    { id: "me", latitude: currentLocation.latitude, longitude: currentLocation.longitude, title: "You are here" }
  ] : [];

  return (
    <View style={styles.mapContainer}>
      <View style={styles.mapHeader}>
        <Pressable style={styles.backButton} onPress={onShowDashboard}>
          <Text style={styles.backButtonText}>← Back</Text>
        </Pressable>
        <Text style={styles.heading}>Public Bathroom Map</Text>
        <Pressable style={styles.mapButton} onPress={loadCurrentLocation}>
          <Text style={styles.mapButtonText}>Refresh Location</Text>
        </Pressable>
      </View>

      <View style={styles.mapInfoPanel}>
        <Text style={styles.sectionTitle}>Your location</Text>
        {currentLocation ? (
          <Text style={styles.itemMeta}>
            📍 {currentLocation.latitude.toFixed(4)}, {currentLocation.longitude.toFixed(4)}
          </Text>
        ) : (
          <Text style={styles.mutedText}>{locationLoading ? "Getting your current location..." : locationMessage || "Location unavailable."}</Text>
        )}
        <Text style={styles.itemMeta}>{bathrooms.length} public bathrooms loaded</Text>
        {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#0f766e" />
        </View>
      ) : (
        <View style={styles.mapWrap}>
          <MapView
            style={styles.map}
            initialRegion={initialRegion}
            showsUserLocation={true}
            showsMyLocationButton={true}
          >
            {currentLocation ? (
              <Marker
                coordinate={currentLocation}
                title="You are here"
                pinColor="#0f766e"
              />
            ) : null}

            {bathrooms.map((bathroom) => (
              <Marker
                key={bathroom.id}
                coordinate={{
                  latitude: bathroom.latitude || 0,
                  longitude: bathroom.longitude || 0
                }}
                title={bathroom.name}
                description={bathroom.location || ""}
                onPress={() => setSelectedBathroom(bathroom)}
              />
            ))}
          </MapView>
        </View>
      )}

      <FlatList
        data={bathrooms}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.mapListContent}
        renderItem={({ item }) => (
          <View style={styles.mapListItem}>
            <View style={styles.mapListItemContent}>
              <View style={styles.listItemHeader}>
                <Text style={styles.itemTitle}>{item.name}</Text>
                <Text style={styles.publicBadge}>PUBLIC</Text>
              </View>
              {item.location ? <Text style={styles.itemMeta}>{item.location}</Text> : null}
              {currentLocation && item.latitude != null && item.longitude != null ? (
                <Text style={styles.itemMeta}>
                  {formatDistance(
                    getDistanceKm(currentLocation, { latitude: item.latitude, longitude: item.longitude })
                  )}
                </Text>
              ) : null}
            </View>
          </View>
        )}
      />

      {selectedBathroom && (
        <View style={styles.infoCard}>
          <Text style={styles.heading}>{selectedBathroom.name}</Text>
          {selectedBathroom.location && <Text style={styles.itemMeta}>{selectedBathroom.location}</Text>}
          <Text style={styles.itemMeta}>
            📍 {selectedBathroom.latitude?.toFixed(4)}, {selectedBathroom.longitude?.toFixed(4)}
          </Text>
          <Pressable style={styles.closeButton} onPress={() => setSelectedBathroom(null)}>
            <Text style={styles.closeButtonText}>Close</Text>
          </Pressable>
        </View>
      )}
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
  },
  toggleText: {
    marginTop: 12,
    textAlign: "center",
    color: "#0f766e",
    fontSize: 14,
    fontWeight: "600"
  },
  divider: {
    height: 1,
    backgroundColor: "#d8dfd4",
    marginVertical: 16
  },
  mapInfoPanel: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    padding: 14,
    borderRadius: 16,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#d8dfd4"
  },
  sectionTitle: {
    color: "#172026",
    fontWeight: "700",
    fontSize: 16,
    marginBottom: 6
  },
  mapContainer: {
    flex: 1,
    backgroundColor: "#f3f5ef"
  },
  mapWrap: {
    height: 320,
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 18,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#d8dfd4"
  },
  map: {
    flex: 1
  },
  mapListContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 24,
    gap: 12
  },
  mapListItem: {
    backgroundColor: "#ffffff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#d8dfd4",
    padding: 14
  },
  mapListItemContent: {
    gap: 8
  },
  secondaryButton: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "#eef5f4",
    borderWidth: 1,
    borderColor: "#c6d8d4"
  },
  secondaryButtonText: {
    color: "#0f766e",
    fontSize: 13,
    fontWeight: "700"
  },
  mapHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: "#ffffff",
    borderBottomWidth: 1,
    borderBottomColor: "#d8dfd4"
  },
  backButton: {
    paddingHorizontal: 8,
    paddingVertical: 6
  },
  backButtonText: {
    color: "#0f766e",
    fontWeight: "700",
    fontSize: 15
  },
  infoCard: {
    position: "absolute",
    bottom: 20,
    left: 16,
    right: 16,
    backgroundColor: "#ffffff",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "#d8dfd4",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3
  },
  closeButton: {
    marginTop: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: "#f0f0f0",
    borderRadius: 8,
    alignItems: "center"
  },
  closeButtonText: {
    color: "#555",
    fontWeight: "600"
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center"
  },
  coordRow: {
    flexDirection: "row",
    gap: 10
  },
  coordInput: {
    flex: 1
  },
  checkboxRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 12,
    marginBottom: 12
  },
  checkbox: {
    width: 20,
    height: 20,
    borderWidth: 1,
    borderColor: "#0f766e",
    borderRadius: 4,
    marginRight: 8,
    alignItems: "center",
    justifyContent: "center"
  },
  checkboxChecked: {
    backgroundColor: "#0f766e"
  },
  checkboxText: {
    color: "#ffffff",
    fontWeight: "bold"
  },
  checkboxLabel: {
    color: "#1f2937",
    fontSize: 14
  },
  headerButtons: {
    flexDirection: "row",
    gap: 10
  },
  mapButton: {
    backgroundColor: "#0f766e",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  mapButtonText: {
    color: "#ffffff",
    fontWeight: "700",
    fontSize: 13
  },
  listItemHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center"
  },
  publicBadge: {
    backgroundColor: "#0f766e",
    color: "#ffffff",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    fontSize: 11,
    fontWeight: "700",
    marginLeft: 8
  }
});
