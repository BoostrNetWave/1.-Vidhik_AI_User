import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '@/lib/api';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';

export type UserFeatureKey =
    | 'document_generator'
    | 'document_review'
    | 'my_documents'
    | 'digital_signature'
    | 'legal_research'
    | 'lawyer_directory'
    | 'case_management'
    | 'live_consultations'
    | 'billing_plans'
    | 'support_tickets';

interface FeatureAccessContextValue {
    userFeatures: Record<string, boolean>;
    lawyerFeatures: Record<string, boolean>;
    loading: boolean;
    isUserFeatureEnabled: (key: UserFeatureKey | string) => boolean;
    refreshFeatures: () => Promise<void>;
}

const FeatureAccessContext = createContext<FeatureAccessContextValue>({
    userFeatures: {},
    lawyerFeatures: {},
    loading: false,
    isUserFeatureEnabled: () => true,
    refreshFeatures: async () => {},
});

export const FeatureAccessProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [userFeatures, setUserFeatures] = useState<Record<string, boolean>>({});
    const [lawyerFeatures, setLawyerFeatures] = useState<Record<string, boolean>>({});
    const [loading, setLoading] = useState(true);

    const refreshFeatures = useCallback(async () => {
        try {
            const res = await api.get('/admin/public/features');
            if (res.data?.success && res.data?.data) {
                setUserFeatures(res.data.data.user || {});
                setLawyerFeatures(res.data.data.lawyer || {});
            }
        } catch {
            // Fail open to defaults if endpoint unreachable
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        refreshFeatures();

        const handleRefresh = () => {
            refreshFeatures();
        };
        window.addEventListener('focus', handleRefresh);
        window.addEventListener('feature_flags_updated', handleRefresh);
        return () => {
            window.removeEventListener('focus', handleRefresh);
            window.removeEventListener('feature_flags_updated', handleRefresh);
        };
    }, [refreshFeatures]);

    const isUserFeatureEnabled = useCallback(
        (key: UserFeatureKey | string) => userFeatures[key] !== false,
        [userFeatures]
    );

    return (
        <FeatureAccessContext.Provider
            value={{
                userFeatures,
                lawyerFeatures,
                loading,
                isUserFeatureEnabled,
                refreshFeatures,
            }}
        >
            {children}
        </FeatureAccessContext.Provider>
    );
};

export const useFeatureAccess = () => useContext(FeatureAccessContext);

export const FeatureGuard: React.FC<{
    featureKey: UserFeatureKey;
    children: React.ReactNode;
}> = ({ featureKey, children }) => {
    const { isUserFeatureEnabled, loading } = useFeatureAccess();
    const navigate = useNavigate();

    if (!loading && !isUserFeatureEnabled(featureKey)) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
                <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-lg p-8 text-center space-y-4">
                    <div className="mx-auto w-12 h-12 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
                        <ShieldAlert className="h-6 w-6" />
                    </div>
                    <h1 className="text-xl font-bold text-slate-900">Feature Currently Unavailable</h1>
                    <p className="text-sm text-slate-600 leading-relaxed">
                        This feature has been temporarily disabled by the platform administrator. Please check back later or use other available tools.
                    </p>
                    <Button
                        type="button"
                        onClick={() => navigate('/dashboard')}
                        className="gap-2"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        Back to Dashboard
                    </Button>
                </div>
            </div>
        );
    }

    return <>{children}</>;
};
