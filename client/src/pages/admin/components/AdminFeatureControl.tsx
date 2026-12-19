import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
    SlidersHorizontal,
    Users,
    Gavel,
    CheckCircle2,
    Ban,
    RotateCcw,
    Loader2,
    ShieldCheck
} from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";

interface FeatureDefinition {
    key: string;
    label: string;
    description: string;
}

const USER_FEATURES: FeatureDefinition[] = [
    { key: 'document_generator', label: 'AI Document Generator', description: 'Generate legal contracts, agreements, and corporate documents with AI.' },
    { key: 'document_review', label: 'Document Review & Lawyer Review', description: 'AI contract analysis and paid lawyer document review requests.' },
    { key: 'my_documents', label: 'My Documents Workspace', description: 'Saved documents repository, editor, and PDF/DOCX downloads.' },
    { key: 'digital_signature', label: 'Digital Signature Studio', description: 'Custom signature placement, multi-party signing links, and digital stamps.' },
    { key: 'legal_research', label: 'Ask Legal Question (AI Research)', description: 'AI legal research assistant and statutory Q&A.' },
    { key: 'lawyer_directory', label: 'Lawyer List & Booking', description: 'Browse verified lawyers, view profiles, and book appointments.' },
    { key: 'case_management', label: 'Case Management', description: 'Create legal cases, track milestones, and pay milestone fees.' },
    { key: 'live_consultations', label: 'Live Consultations', description: 'Schedule and join live video/audio consultations with lawyers.' },
    { key: 'billing_plans', label: 'Billing & Subscription Plans', description: 'Manage plans, upgrades, and extra credit packs.' },
    { key: 'support_tickets', label: 'Support Tickets', description: 'Raise and track user support tickets.' },
];

const LAWYER_FEATURES: FeatureDefinition[] = [
    { key: 'bookings', label: 'Bookings', description: 'Manage incoming client consultation & appointment bookings.' },
    { key: 'live_consultations', label: 'Live Consultations', description: 'Host scheduled live consultation rooms with clients.' },
    { key: 'case_management', label: 'Case Management', description: 'Accept cases, manage milestones, and submit milestone deliverables.' },
    { key: 'subscription', label: 'Lawyer Subscription', description: 'Manage lawyer membership plans.' },
    { key: 'payments', label: 'Payments & Payouts', description: 'View earnings, bank details, and payout history.' },
    { key: 'blog_posts', label: 'Blog Posts', description: 'Write and manage legal blog articles from the lawyer portal.' },
    { key: 'support', label: 'Lawyer Support', description: 'Access lawyer helpdesk and support tickets.' },
    { key: 'website_content', label: 'Website Content', description: 'Manage lawyer profile/website content settings.' },
];

export function AdminFeatureControl() {
    const [userFlags, setUserFlags] = useState<Record<string, boolean>>({});
    const [lawyerFlags, setLawyerFlags] = useState<Record<string, boolean>>({});
    const [loading, setLoading] = useState(true);
    const [savingKey, setSavingKey] = useState<string | null>(null);
    const [updatedAt, setUpdatedAt] = useState<string | null>(null);

    const fetchFlags = async () => {
        try {
            setLoading(true);
            const res = await api.get('/admin/features');
            if (res.data?.success && res.data?.data) {
                setUserFlags(res.data.data.user || {});
                setLawyerFlags(res.data.data.lawyer || {});
                setUpdatedAt(res.data.updatedAt || null);
            }
        } catch (err) {
            toast.error('Failed to load feature access controls');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchFlags();
    }, []);

    const saveFlags = async (
        nextUser: Record<string, boolean>,
        nextLawyer: Record<string, boolean>,
        keyLabel?: string
    ) => {
        try {
            setSavingKey(keyLabel || 'all');
            const res = await api.put('/admin/features', {
                user: nextUser,
                lawyer: nextLawyer
            });
            if (res.data?.success) {
                setUserFlags(res.data.data.user);
                setLawyerFlags(res.data.data.lawyer);
                setUpdatedAt(res.data.updatedAt || new Date().toISOString());
                window.dispatchEvent(new Event('feature_flags_updated'));
                toast.success('Feature access updated live across platform');
            }
        } catch (err) {
            toast.error('Failed to update feature access');
            fetchFlags();
        } finally {
            setSavingKey(null);
        }
    };

    const handleToggle = (scope: 'user' | 'lawyer', key: string) => {
        if (scope === 'user') {
            const current = userFlags[key] !== false;
            const nextUser = { ...userFlags, [key]: !current };
            setUserFlags(nextUser);
            saveFlags(nextUser, lawyerFlags, `user.${key}`);
        } else {
            const current = lawyerFlags[key] !== false;
            const nextLawyer = { ...lawyerFlags, [key]: !current };
            setLawyerFlags(nextLawyer);
            saveFlags(userFlags, nextLawyer, `lawyer.${key}`);
        }
    };

    const handleEnableAll = () => {
        const allUser: Record<string, boolean> = {};
        USER_FEATURES.forEach(f => { allUser[f.key] = true; });
        const allLawyer: Record<string, boolean> = {};
        LAWYER_FEATURES.forEach(f => { allLawyer[f.key] = true; });
        setUserFlags(allUser);
        setLawyerFlags(allLawyer);
        saveFlags(allUser, allLawyer, 'all');
    };

    if (loading) {
        return (
            <div className="flex h-64 items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    const disabledUserCount = USER_FEATURES.filter(f => userFlags[f.key] === false).length;
    const disabledLawyerCount = LAWYER_FEATURES.filter(f => lawyerFlags[f.key] === false).length;

    const renderToggleList = (
        scope: 'user' | 'lawyer',
        items: FeatureDefinition[],
        flags: Record<string, boolean>
    ) => (
        <div className="divide-y divide-border">
            {items.map((item) => {
                const enabled = flags[item.key] !== false;
                const isSavingThis = savingKey === `${scope}.${item.key}`;
                return (
                    <div
                        key={item.key}
                        className="py-3.5 px-1 flex items-center justify-between gap-4"
                    >
                        <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-sm text-foreground">
                                    {item.label}
                                </span>
                                {enabled ? (
                                    <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-200 text-[10px] gap-1">
                                        <CheckCircle2 className="h-3 w-3" /> Visible
                                    </Badge>
                                ) : (
                                    <Badge className="bg-rose-500/15 text-rose-700 border-rose-200 text-[10px] gap-1">
                                        <Ban className="h-3 w-3" /> Hidden
                                    </Badge>
                                )}
                            </div>
                            <p className="text-xs text-muted-foreground">
                                {item.description}
                            </p>
                        </div>

                        <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            disabled={Boolean(savingKey)}
                            onClick={() => handleToggle(scope, item.key)}
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                                enabled ? 'bg-emerald-600' : 'bg-slate-300'
                            } ${isSavingThis ? 'opacity-60' : ''}`}
                        >
                            <span
                                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                                    enabled ? 'translate-x-5' : 'translate-x-0'
                                }`}
                            />
                        </button>
                    </div>
                );
            })}
        </div>
    );

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
                        <SlidersHorizontal className="h-6 w-6 text-primary" />
                        Feature Access Control
                    </h2>
                    <p className="text-sm text-muted-foreground mt-1">
                        Turn any feature ON or OFF in real time. Disabled features are immediately removed from the live User and Lawyer portals.
                    </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    {updatedAt && (
                        <span className="text-xs text-muted-foreground hidden md:inline">
                            Last updated: {new Date(updatedAt).toLocaleString()}
                        </span>
                    )}
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={Boolean(savingKey)}
                        onClick={handleEnableAll}
                        className="gap-1.5"
                    >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Enable All Features
                    </Button>
                </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {/* User Panel Controls */}
                <Card>
                    <CardHeader className="pb-3">
                        <div className="flex items-center justify-between">
                            <CardTitle className="text-base flex items-center gap-2">
                                <Users className="h-4 w-4 text-indigo-600" />
                                User Panel Features
                            </CardTitle>
                            <Badge variant="outline" className="text-xs">
                                {USER_FEATURES.length - disabledUserCount}/{USER_FEATURES.length} Active
                            </Badge>
                        </div>
                        <CardDescription>
                            Controls sidebar visibility and route access for normal platform users.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        {renderToggleList('user', USER_FEATURES, userFlags)}
                    </CardContent>
                </Card>

                {/* Lawyer Panel Controls */}
                <Card>
                    <CardHeader className="pb-3">
                        <div className="flex items-center justify-between">
                            <CardTitle className="text-base flex items-center gap-2">
                                <Gavel className="h-4 w-4 text-emerald-600" />
                                Lawyer Panel Features
                            </CardTitle>
                            <Badge variant="outline" className="text-xs">
                                {LAWYER_FEATURES.length - disabledLawyerCount}/{LAWYER_FEATURES.length} Active
                            </Badge>
                        </div>
                        <CardDescription>
                            Controls sidebar visibility and route access for registered lawyers.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        {renderToggleList('lawyer', LAWYER_FEATURES, lawyerFlags)}
                    </CardContent>
                </Card>
            </div>

            <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/40 border rounded-lg p-3">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>
                    Changes take effect immediately on the deployed website without restarting or redeploying servers.
                </span>
            </div>
        </div>
    );
}

export default AdminFeatureControl;
