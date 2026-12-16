"use client"

import { createContext, useContext, useState, useRef, useEffect, type ReactNode } from "react"
import { apiGet, apiPost, apiPut, setApiDedupeScope } from "@/lib/api"

import { toast } from "sonner"

interface User {
    _id?: string
    name: string
    email: string
    phone: string
}

interface AuthContextType {
    user: User | null
    isAuthenticated: boolean
    isHydrated: boolean
    loginEvent: number  // Increments on each login — cart/wishlist watch this
    login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>
    signup: (name: string, email: string, phone: string, password: string) => Promise<{ success: boolean; error?: string }>
    logout: () => Promise<boolean>
    updateProfile: (data: Partial<User>) => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null)
    const [isHydrated, setIsHydrated] = useState(false)
    const [loginEvent, setLoginEvent] = useState(0)

    const generation = useRef(0)
    const marker = "handloomer:customer-change"
    const publish = () => {
        try { localStorage.setItem(marker, crypto.randomUUID()) } catch {}
    }
    const apply = (profile: any) => {
        if (profile && (!profile._id || profile.storeId !== "handloomer" || profile.role !== "user")) {
            throw new Error("Unexpected storefront profile")
        }
        generation.current++
        setApiDedupeScope(profile?._id || "anon")
        setUser(profile ? { _id: profile._id, name: profile.name, email: profile.email, phone: profile.phone } : null)
        setIsHydrated(true)
        if (!profile) setLoginEvent(0)
    }

    useEffect(() => {
        try {
            localStorage.removeItem("user_token")
            localStorage.removeItem("auth_user")
        } catch {}
        const epoch = ++generation.current
        apiGet("/api/user/profile", {cache:"no-store"}).then(data => {
            if (generation.current === epoch) apply(data.user)
        }).catch(() => {
            if (generation.current === epoch) apply(null)
        })
        const expire = () => apply(null)
        const changed = (event: StorageEvent) => {
            if (event.key === marker) window.location.reload()
        }
        window.addEventListener("auth:session_expired", expire)
        window.addEventListener("storage", changed)
        return () => {
            generation.current++
            window.removeEventListener("auth:session_expired", expire)
            window.removeEventListener("storage", changed)
        }
    }, [])

    const authenticate = async (path: string, fields: Record<string,string>) => {
        const epoch = ++generation.current
        try {
            const data = await apiPost(path, fields)
            const issued = data.user || data
            if (!issued._id || issued.storeId !== "handloomer") throw new Error("Unexpected store")
            setApiDedupeScope("anon")
            const profile = await apiGet("/api/user/profile", {cache:"no-store"})
            if (epoch !== generation.current || profile.user?._id !== issued._id) throw new Error("Session changed. Please retry.")
            apply(profile.user)
            setLoginEvent(prev => prev + 1)
            publish()
            return {success:true}
        } catch (e:any) {
            return {success:false,error:e.message || "Sign-in failed"}
        }
    }
    const signup = (name:string,email:string,phone:string,password:string) =>
        authenticate("/api/user/register", {name,email,phone,password})
    const login = (email:string,password:string) => authenticate("/api/user/login", {email,password})
    const logout = async () => {
        try {
            await apiPost("/api/user/logout", {})
            apply(null)
            publish()
            return true
        } catch {
            toast.error("Sign out failed. Please retry.")
            return false
        }
    }
    const updateProfile = async (data: Partial<User>) => {
        if (!user) return
        const epoch = generation.current
        await apiPut("/api/user/profile", data)
        if (generation.current === epoch) setUser({...user, ...data, _id:user._id})
    }

    return (
        <AuthContext.Provider key={user?._id || "guest"}
            value={{
                user,
                isAuthenticated: !!user,
                isHydrated,
                loginEvent,
                login,
                signup,
                logout,
                updateProfile,
            }}
        >
            {children}
        </AuthContext.Provider>
    )
}

export function useAuth() {
    const context = useContext(AuthContext)
    if (context === undefined) {
        throw new Error("useAuth must be used within an AuthProvider")
    }
    return context
}
