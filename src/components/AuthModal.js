"use client";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Modal,
  ModalHeader,
  ModalBody,
  Nav,
  NavItem,
  NavLink,
  TabContent,
  TabPane,
  Form,
  FormGroup,
  Label,
  Input,
  Button,
  Alert,
  Spinner,
  FormFeedback,
} from "reactstrap";
import { PAKISTAN_CITIES, getPostalCodeForCity } from "@/lib/pakistan-cities";
import { isNativeApp, nativeGoogleSignIn } from "@/lib/native-auth";

// Facebook & WhatsApp sign-in are temporarily hidden from the login/signup modal.
// The handlers, routes, and OTP screens behind them are left in place to re-enable later.
const SHOW_FACEBOOK_LOGIN = false;
const SHOW_WHATSAPP_LOGIN = false;

export default function AuthModal({ isOpen, toggle, onAuthSuccess, onLoginSuccess, onRegisterSuccess, initialError }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("login");
  const [loginData, setLoginData] = useState({ email: "", password: "" });
  const [registerData, setRegisterData] = useState({
    name: "",
    email: "",
    addressHouseNo: "",
    addressStreetNo: "",
    addressArea: "",
    addressCity: "",
    addressPostalCode: "",
    addressCountry: "PAKISTAN",
    referralCode: "",
    password: "",
    confirm: "",
  });
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [referralFromQuery, setReferralFromQuery] = useState("");
  const referralLocked = Boolean(referralFromQuery);

  const emailRef = useRef(null);
  const referralRef = useRef(null);
  const confirmRef = useRef(null);

  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  const [verifyContext, setVerifyContext] = useState(null); // { email, origin, user } | null
  const [otpCode, setOtpCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [showWhatsappEntry, setShowWhatsappEntry] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setVerifyContext(null);
      setOtpCode("");
      setResendCooldown(0);
      setSubmitting(false);
      setFieldErrors({});
      setShowWhatsappEntry(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !initialError) {
      return;
    }
    const timeoutId = setTimeout(() => {
      setError(initialError);
    }, 0);
    return () => clearTimeout(timeoutId);
  }, [isOpen, initialError]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((current) => Math.max(0, current - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  function completeAuth(user, origin) {
    window.dispatchEvent(new CustomEvent("batjee:login", { detail: { user } }));
    onAuthSuccess(user);
    if (origin === "register") {
      onRegisterSuccess?.(user);
    } else {
      onLoginSuccess?.(user);
    }
    toggle();
    if (origin === "register" ? !onRegisterSuccess : !onLoginSuccess) {
      router.push("/dashboard");
    }
  }

  const [phone, setPhone] = useState("");
  const [phoneSubmitting, setPhoneSubmitting] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const referralParam = String(params.get("ref") || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 24);

    setReferralFromQuery(referralParam);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !referralFromQuery) {
      return;
    }

    setActiveTab("register");
    setRegisterData((current) => {
      if (current.referralCode === referralFromQuery) {
        return current;
      }

      return {
        ...current,
        referralCode: referralFromQuery,
      };
    });
  }, [isOpen, referralFromQuery]);

  async function handleNativeGoogleLogin() {
    setError("");
    setGoogleSubmitting(true);

    let idToken;
    try {
      idToken = await nativeGoogleSignIn();
    } catch (err) {
      const message = err?.message || "";
      if (!/cancel/i.test(message)) {
        // TODO: once native Google sign-in is confirmed working end to end,
        // collapse this back to a plain "Google sign-in failed" message.
        setError(`Google sign-in failed (native SDK): ${message || "unknown error"}`);
      }
      setGoogleSubmitting(false);
      return;
    }

    try {
      const res = await fetch("/api/auth/google/native", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken, referralCode: registerData.referralCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(`Google sign-in failed (server): ${data?.error || res.status}`);
        return;
      }
      completeAuth(data.user, "login");
    } catch (err) {
      setError("Google sign-in failed. Please try again.");
    } finally {
      setGoogleSubmitting(false);
    }
  }

  async function handleLogin(e) {
    e.preventDefault();
    setError("");
    if (!loginData.email || !loginData.password) {
      setError("Please enter your email and password.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginData.email, password: loginData.password })
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login failed.");
        return;
      }
      if (data.requiresVerification) {
        setVerifyContext({ email: data.user.email, channel: "email", origin: "login" });
        return;
      }
      completeAuth(data.user, "login");
    } catch (err) {
      setError("Login failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    setError("");
    setFieldErrors({});
    if (
      !registerData.name ||
      !registerData.email ||
      !registerData.addressHouseNo.trim() ||
      !registerData.addressStreetNo.trim() ||
      !registerData.addressArea.trim() ||
      !registerData.addressCity.trim() ||
      !registerData.addressPostalCode.trim() ||
      !registerData.addressCountry.trim() ||
      !registerData.password ||
      !registerData.confirm
    ) {
      setError("Please fill in all fields.");
      return;
    }
    if (registerData.password !== registerData.confirm) {
      setFieldErrors({ confirm: "Passwords do not match." });
      confirmRef.current?.focus();
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: registerData.name,
          email: registerData.email,
          addressHouseNo: registerData.addressHouseNo.trim(),
          addressStreetNo: registerData.addressStreetNo.trim(),
          addressArea: registerData.addressArea.trim(),
          addressCity: registerData.addressCity.trim(),
          addressPostalCode: registerData.addressPostalCode.trim(),
          addressCountry: registerData.addressCountry.trim(),
          referralCode: registerData.referralCode.trim(),
          password: registerData.password
        })
      });
      const data = await res.json();
      if (!res.ok) {
        const message = data.error || "Registration failed.";
        if (/email/i.test(message)) {
          setFieldErrors({ email: message });
          emailRef.current?.focus();
        } else if (/referral/i.test(message)) {
          setFieldErrors({ referralCode: message });
          referralRef.current?.focus();
        } else {
          setError(message);
        }
        return;
      }
      if (data.requiresVerification) {
        setVerifyContext({ email: data.user.email, channel: "email", origin: "register" });
        return;
      }
      completeAuth(data.user, "register");
    } catch (err) {
      setError("Registration failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyOtp(e) {
    e.preventDefault();
    setError("");
    if (!otpCode.trim()) {
      setError("Please enter the verification code.");
      return;
    }
    setVerifying(true);
    try {
      const endpoint =
        verifyContext?.channel === "whatsapp" ? "/api/auth/whatsapp/verify" : "/api/auth/verify-otp";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: otpCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Verification failed.");
        return;
      }
      completeAuth(data.user, verifyContext?.origin);
    } catch (err) {
      setError("Verification failed. Please try again.");
    } finally {
      setVerifying(false);
    }
  }

  async function handleResendOtp() {
    setError("");
    setResending(true);
    try {
      const endpoint =
        verifyContext?.channel === "whatsapp" ? "/api/auth/whatsapp/resend" : "/api/auth/resend-otp";
      const res = await fetch(endpoint, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to resend code.");
        return;
      }
      setResendCooldown(60);
    } catch (err) {
      setError("Failed to resend code. Please try again.");
    } finally {
      setResending(false);
    }
  }

  async function handleStartWhatsapp(e) {
    e.preventDefault();
    setError("");
    if (!phone.trim()) {
      setError("Please enter your phone number.");
      return;
    }
    setPhoneSubmitting(true);
    try {
      const res = await fetch("/api/auth/whatsapp/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: phone.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to send verification code.");
        return;
      }
      setVerifyContext({ phone: data.phone, channel: "whatsapp", origin: activeTab === "register" ? "register" : "login" });
    } catch (err) {
      setError("Failed to send verification code. Please try again.");
    } finally {
      setPhoneSubmitting(false);
    }
  }

  function handleCityChange(e) {
    const city = e.target.value;
    setRegisterData((current) => ({
      ...current,
      addressCity: city,
      addressPostalCode: getPostalCodeForCity(city),
    }));
  }

  function switchTab(tab) {
    setActiveTab(tab);
    setError("");
    setFieldErrors({});
  }

  if (verifyContext) {
    const isWhatsapp = verifyContext.channel === "whatsapp";
    return (
      <Modal isOpen={isOpen} toggle={toggle} centered>
        <ModalHeader toggle={toggle}>{isWhatsapp ? "Verify your phone" : "Verify your email"}</ModalHeader>
        <ModalBody>
          {error && <Alert color="danger">{error}</Alert>}
          <p style={{ fontSize: 14 }}>
            We sent a 6-digit code {isWhatsapp ? "via WhatsApp to" : "to"}{" "}
            <strong>{isWhatsapp ? verifyContext.phone : verifyContext.email}</strong>. Enter it below to
            continue.
          </p>
          <Form onSubmit={handleVerifyOtp}>
            <FormGroup>
              <Label for="otp-code">Verification Code</Label>
              <Input
                id="otp-code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="123456"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
                autoComplete="one-time-code"
                autoFocus
              />
            </FormGroup>
            <Button color="primary" block type="submit" disabled={verifying}>
              {verifying ? (
                <>
                  <Spinner size="sm" className="me-2" /> Verifying...
                </>
              ) : (
                "Verify"
              )}
            </Button>
            <p className="text-center mt-3 mb-0" style={{ fontSize: 14 }}>
              Didn&apos;t get a code?{" "}
              <span
                style={{
                  color: resendCooldown > 0 || resending ? "#94a3b8" : "#0d6efd",
                  cursor: resendCooldown > 0 || resending ? "default" : "pointer",
                }}
                onClick={() => {
                  if (resendCooldown > 0 || resending) return;
                  handleResendOtp();
                }}
              >
                {resendCooldown > 0 ? `Resend code (${resendCooldown}s)` : "Resend code"}
              </span>
            </p>
          </Form>
        </ModalBody>
      </Modal>
    );
  }

  if (showWhatsappEntry) {
    return (
      <Modal isOpen={isOpen} toggle={toggle} centered>
        <ModalHeader toggle={toggle}>Continue with WhatsApp</ModalHeader>
        <ModalBody>
          <button
            type="button"
            onClick={() => {
              setShowWhatsappEntry(false);
              setError("");
            }}
            className="d-flex align-items-center gap-1 mb-3"
            style={{ background: "none", border: "none", padding: 0, color: "#0d6efd", fontSize: 14 }}
          >
            ← Back
          </button>

          {error && <Alert color="danger">{error}</Alert>}

          <Form onSubmit={handleStartWhatsapp}>
            <FormGroup>
              <Label for="phone-number">Phone Number</Label>
              <Input
                id="phone-number"
                type="tel"
                placeholder="+923001234567"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                autoComplete="tel"
                autoFocus
              />
              <small className="text-muted d-block mt-2">
                Include your country code. We&apos;ll text you a 6-digit code on WhatsApp — this
                works for both signing in and creating a new account.
              </small>
            </FormGroup>
            <Button color="success" block type="submit" disabled={phoneSubmitting}>
              {phoneSubmitting ? (
                <>
                  <Spinner size="sm" className="me-2" /> Sending code...
                </>
              ) : (
                "Send code via WhatsApp"
              )}
            </Button>
          </Form>
        </ModalBody>
      </Modal>
    );
  }

  return (
    <Modal isOpen={isOpen} toggle={toggle} centered>
      <ModalHeader toggle={toggle}>
        {activeTab === "login" ? "Sign in to PakDeals" : "Create an Account"}
      </ModalHeader>
      <ModalBody>
        <Nav tabs className="mb-3">
          <NavItem>
            <NavLink
              href="#"
              active={activeTab === "login"}
              onClick={() => switchTab("login")}
              style={{ cursor: "pointer", fontWeight: activeTab === "login" ? 600 : 400 }}
            >
              Login
            </NavLink>
          </NavItem>
          <NavItem>
            <NavLink
              href="#"
              active={activeTab === "register"}
              onClick={() => switchTab("register")}
              style={{ cursor: "pointer", fontWeight: activeTab === "register" ? 600 : 400 }}
            >
              Sign up
            </NavLink>
          </NavItem>
        </Nav>

        <div className="d-grid gap-2 mb-3">
          <Button
            tag={isNativeApp() ? "button" : "a"}
            type={isNativeApp() ? "button" : undefined}
            href={
              isNativeApp()
                ? undefined
                : registerData.referralCode
                  ? `/api/auth/google?ref=${encodeURIComponent(registerData.referralCode)}`
                  : "/api/auth/google"
            }
            color="light"
            disabled={googleSubmitting}
            className="border d-flex align-items-center justify-content-center gap-2"
            onClick={(e) => {
              if (isNativeApp()) {
                e.preventDefault();
                handleNativeGoogleLogin();
              }
            }}
          >
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.9c1.7-1.57 2.7-3.88 2.7-6.62z" />
              <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.9-2.26c-.8.54-1.84.86-3.06.86-2.35 0-4.34-1.59-5.05-3.72H.9v2.33A9 9 0 0 0 9 18z" />
              <path fill="#FBBC05" d="M3.95 10.7A5.4 5.4 0 0 1 3.66 9c0-.59.1-1.16.29-1.7V4.97H.9A9 9 0 0 0 0 9c0 1.45.35 2.83.9 4.03z" />
              <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .9 4.97l3.05 2.33C4.66 5.17 6.65 3.58 9 3.58z" />
            </svg>
            Continue with Google
          </Button>
          {SHOW_FACEBOOK_LOGIN && (
            <Button
              tag="a"
              href="/api/auth/facebook"
              className="text-white d-flex align-items-center justify-content-center gap-2"
              style={{ background: "#1877F2", borderColor: "#1877F2" }}
            >
              <svg width="18" height="18" viewBox="0 0 18 18" fill="#fff" aria-hidden="true">
                <path d="M18 9a9 9 0 1 0-10.4 8.9v-6.3H5.3V9h2.3V7c0-2.3 1.36-3.56 3.45-3.56.98 0 2 .17 2 .17v2.2h-1.13c-1.11 0-1.46.7-1.46 1.4V9h2.5l-.4 2.6h-2.1v6.3A9 9 0 0 0 18 9z" />
              </svg>
              Continue with Facebook
            </Button>
          )}
          {SHOW_WHATSAPP_LOGIN && (
            <Button
              type="button"
              onClick={() => {
                setError("");
                setShowWhatsappEntry(true);
              }}
              className="text-white d-flex align-items-center justify-content-center gap-2"
              style={{ background: "#25D366", borderColor: "#25D366" }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="#fff" aria-hidden="true">
                <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.85.5 3.58 1.36 5.08L2 22l5.25-1.37a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91C21.96 6.45 17.5 2 12.04 2zm5.86 14.08c-.25.7-1.45 1.33-2 1.42-.51.08-1.12.11-1.8-.11-.42-.13-.96-.31-1.65-.6-2.9-1.25-4.79-4.17-4.94-4.36-.14-.19-1.18-1.57-1.18-3 0-1.42.75-2.12 1.02-2.41.27-.29.58-.36.78-.36.19 0 .39 0 .56.01.18.01.42-.07.66.5.25.6.85 2.07.92 2.22.07.15.12.33.02.53-.09.19-.14.31-.28.48-.14.17-.29.37-.42.5-.14.14-.28.29-.12.57.16.28.71 1.17 1.53 1.9 1.05.94 1.94 1.23 2.22 1.37.28.14.44.12.6-.07.16-.19.68-.79.87-1.07.18-.28.37-.23.62-.14.25.09 1.6.76 1.87.9.28.14.46.21.53.32.07.12.07.68-.18 1.38z" />
              </svg>
              Continue with WhatsApp
            </Button>
          )}
        </div>
        <div className="text-center text-muted mb-3" style={{ fontSize: 13 }}>or</div>

        {error && <Alert color="danger">{error}</Alert>}

        <TabContent activeTab={activeTab}>
          <TabPane tabId="login">
            <Form onSubmit={handleLogin}>
              <FormGroup>
                <Label for="login-email">Email</Label>
                <Input
                  id="login-email"
                  type="email"
                  placeholder="you@example.com"
                  value={loginData.email}
                  onChange={(e) => setLoginData({ ...loginData, email: e.target.value })}
                  autoComplete="email"
                />
              </FormGroup>
              <FormGroup>
                <Label for="login-password">Password</Label>
                <Input
                  id="login-password"
                  type="password"
                  placeholder="••••••••"
                  value={loginData.password}
                  onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                  autoComplete="current-password"
                />
              </FormGroup>
              <Button color="primary" block type="submit" disabled={submitting}>
                {submitting ? (
                  <>
                    <Spinner size="sm" className="me-2" /> Signing in...
                  </>
                ) : (
                  "Sign In"
                )}
              </Button>
              <p className="text-center mt-3 mb-0" style={{ fontSize: 14 }}>
                No account?{" "}
                <span
                  style={{ color: "#0d6efd", cursor: "pointer" }}
                  onClick={() => switchTab("register")}
                >
                  Register here
                </span>
              </p>
            </Form>
          </TabPane>

          <TabPane tabId="register">
            <Form onSubmit={handleRegister}>
              <FormGroup>
                <Label for="reg-name">Full Name</Label>
                <Input
                  id="reg-name"
                  type="text"
                  placeholder="Juan dela Cruz"
                  value={registerData.name}
                  onChange={(e) => setRegisterData({ ...registerData, name: e.target.value })}
                  autoComplete="name"
                />
              </FormGroup>
              <FormGroup>
                <Label for="reg-email">Email</Label>
                <Input
                  id="reg-email"
                  type="email"
                  placeholder="you@example.com"
                  value={registerData.email}
                  onChange={(e) => {
                    setRegisterData({ ...registerData, email: e.target.value });
                    setFieldErrors((current) => ({ ...current, email: undefined }));
                  }}
                  autoComplete="email"
                  innerRef={emailRef}
                  invalid={Boolean(fieldErrors.email)}
                />
                {fieldErrors.email && <FormFeedback>{fieldErrors.email}</FormFeedback>}
              </FormGroup>
              <FormGroup>
                <Label for="reg-referral">Referral Code <span className="text-muted">(Optional)</span></Label>
                <Input
                  id="reg-referral"
                  type="text"
                  placeholder="Enter referral code"
                  value={registerData.referralCode}
                  disabled={referralLocked}
                  onChange={(e) => {
                    setRegisterData({
                      ...registerData,
                      referralCode: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 24),
                    });
                    setFieldErrors((current) => ({ ...current, referralCode: undefined }));
                  }}
                  autoComplete="off"
                  innerRef={referralRef}
                  invalid={Boolean(fieldErrors.referralCode)}
                />
                {fieldErrors.referralCode && <FormFeedback>{fieldErrors.referralCode}</FormFeedback>}
                <small className="text-muted d-block mt-2">
                  {referralLocked
                    ? "This referral code came from your invite link and cannot be changed here."
                    : "If someone shared a PakDeals referral with you, paste the code here before creating your account."}
                </small>
              </FormGroup>
              <FormGroup>
                <Label for="reg-country">Country</Label>
                <Input id="reg-country" type="text" value={registerData.addressCountry} disabled readOnly />
              </FormGroup>
              <FormGroup>
                <Label for="reg-city">City Name</Label>
                <Input
                  id="reg-city"
                  type="select"
                  value={registerData.addressCity}
                  onChange={handleCityChange}
                  required
                >
                  <option value="">Select a city</option>
                  {PAKISTAN_CITIES.map((city) => (
                    <option key={city.name} value={city.name}>
                      {city.name}
                    </option>
                  ))}
                </Input>
              </FormGroup>
              <FormGroup>
                <Label for="reg-postal">Postal Code</Label>
                <Input
                  id="reg-postal"
                  type="text"
                  placeholder="Auto-filled from selected city"
                  value={registerData.addressPostalCode}
                  disabled
                  readOnly
                  required
                />
              </FormGroup>
              <FormGroup>
                <Label for="reg-house">House No.</Label>
                <Input
                  id="reg-house"
                  type="text"
                  placeholder="e.g. 12-B"
                  value={registerData.addressHouseNo}
                  onChange={(e) => setRegisterData({ ...registerData, addressHouseNo: e.target.value })}
                  autoComplete="street-address"
                  required
                />
              </FormGroup>
              <FormGroup>
                <Label for="reg-street">Street No.</Label>
                <Input
                  id="reg-street"
                  type="text"
                  placeholder="e.g. 7"
                  value={registerData.addressStreetNo}
                  onChange={(e) => setRegisterData({ ...registerData, addressStreetNo: e.target.value })}
                  required
                />
              </FormGroup>
              <FormGroup>
                <Label for="reg-area">Sector / Area / Sub-locality</Label>
                <Input
                  id="reg-area"
                  type="text"
                  placeholder="e.g. DHA Phase 5"
                  value={registerData.addressArea}
                  onChange={(e) => setRegisterData({ ...registerData, addressArea: e.target.value })}
                  required
                />
              </FormGroup>
              <FormGroup>
                <Label for="reg-password">Password</Label>
                <Input
                  id="reg-password"
                  type="password"
                  placeholder="Min. 6 characters"
                  value={registerData.password}
                  onChange={(e) => setRegisterData({ ...registerData, password: e.target.value })}
                  autoComplete="new-password"
                />
              </FormGroup>
              <FormGroup>
                <Label for="reg-confirm">Confirm Password</Label>
                <Input
                  id="reg-confirm"
                  type="password"
                  placeholder="Repeat password"
                  value={registerData.confirm}
                  onChange={(e) => {
                    setRegisterData({ ...registerData, confirm: e.target.value });
                    setFieldErrors((current) => ({ ...current, confirm: undefined }));
                  }}
                  autoComplete="new-password"
                  innerRef={confirmRef}
                  invalid={Boolean(fieldErrors.confirm)}
                />
                {fieldErrors.confirm && <FormFeedback>{fieldErrors.confirm}</FormFeedback>}
              </FormGroup>
              <Button color="primary" block type="submit" disabled={submitting}>
                {submitting ? (
                  <>
                    <Spinner size="sm" className="me-2" /> Creating account...
                  </>
                ) : (
                  "Create Account"
                )}
              </Button>
              <p className="text-center mt-3 mb-0" style={{ fontSize: 14 }}>
                Already have an account?{" "}
                <span
                  style={{ color: "#0d6efd", cursor: "pointer" }}
                  onClick={() => switchTab("login")}
                >
                  Sign in
                </span>
              </p>
            </Form>
          </TabPane>
        </TabContent>
      </ModalBody>
    </Modal>
  );
}
