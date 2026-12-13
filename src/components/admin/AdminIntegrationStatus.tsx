'use client';

interface IntegrationsState {
  environment: 'emulator' | 'production' | 'unknown';
  firebase: string;
  firestore: string;
  gemini: string;
  supabaseStorage: string;
  firebaseStorage: string;
  smtpEmail: string;
  spatialComputing: string;
}

interface AdminIntegrationStatusProps {
  status: IntegrationsState | null;
  loading: boolean;
}

function getStatusColors(status: string) {
  switch (status) {
    case 'Configured':
      return {
        dot: 'bg-[#10B981]',
        text: 'text-[#047857]',
      };

    case 'Local emulator':
      return {
        dot: 'bg-[#3B82F6]',
        text: 'text-[#1D4ED8]',
      };

    case 'Not configured':
    case 'Connection not verified':
      return {
        dot: 'bg-[#F59E0B]',
        text: 'text-[#B45309]',
      };

    case 'Invalid configuration':
      return {
        dot: 'bg-[#EF4444]',
        text: 'text-[#B91C1C]',
      };

    default:
      return {
        dot: 'bg-[#94A3B8]',
        text: 'text-[#64748B]',
      };
  }
}

export default function AdminIntegrationStatus({
  status,
  loading,
}: AdminIntegrationStatusProps) {
  const integrations = [
    {
      name: 'Firebase Auth & SDK',
      category: 'Authentication',
      status: status?.firebase,
      description:
        'Client SDK configuration and user session management',
    },
    {
      name: 'Cloud Firestore',
      category: 'Database',
      status: status?.firestore,
      description:
        'Authoritative product data and security rules',
    },
    {
      name: 'Google Gemini AI',
      category: 'Intelligence',
      status: status?.gemini,
      description:
        'Multimodal room analysis and furniture recommendations',
    },
    {
      name: 'Supabase Storage',
      category: 'Private Storage',
      status: status?.supabaseStorage,
      description:
        'Private room photographs and protected signed URLs',
    },
    {
      name: 'Firebase Storage',
      category: 'Product Media',
      status: status?.firebaseStorage,
      description:
        'Furniture images and 3D model file uploads',
    },
    {
      name: 'SMTP Email',
      category: 'Communication',
      status: status?.smtpEmail,
      description:
        'Custom branded account verification emails',
    },
    {
      name: 'AR / Spatial Computing',
      category: 'Augmented Reality',
      status: status?.spatialComputing,
      description:
        '3D model spatial preview and mobile AR pipeline',
    },
  ];

  const environmentLabel = loading
    ? 'Checking environment...'
    : status?.environment === 'emulator'
      ? 'Emulator Mode'
      : status?.environment === 'production'
        ? 'Cloud Mode'
        : 'Environment Unknown';

  return (
    <div className="rounded-2xl bg-white border border-[#E2E8F0] p-6 sm:p-8 card-shadow">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#E2E8F0]">
        <div>
          <h2 className="text-base font-bold text-[#111827]">
            System Integrations
          </h2>

          <p className="text-xs text-[#64748B] mt-0.5">
            Service configuration and environment indicators
          </p>
        </div>

        <span className="mt-2 sm:mt-0 text-[10px] font-semibold text-[#475569] bg-[#F1F5F9] px-3 py-1 rounded-full border border-[#E2E8F0]">
          {environmentLabel}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
        {integrations.map((item) => {
          const currentStatus = loading
            ? 'Checking...'
            : item.status || 'Unavailable';

          const colors = getStatusColors(currentStatus);

          return (
            <div
              key={item.name}
              className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] hover:border-slate-300 transition-colors"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                    {item.category}
                  </span>

                  <h3 className="text-xs font-bold text-[#111827] mt-0.5">
                    {item.name}
                  </h3>
                </div>

                <span className={`inline-flex items-center text-xs font-semibold ${colors.text}`}>
                  <span
                    className={`w-2 h-2 rounded-full mr-1.5 ${colors.dot}`}
                  />

                  {currentStatus}
                </span>
              </div>

              <p className="text-xs text-[#475569] mt-2.5 leading-relaxed">
                {item.description}
              </p>
            </div>
          );
        })}
      </div>

      <p className="mt-4 text-[10px] text-[#64748B] italic">
        Configuration indicators only. External service
        connectivity is not verified.
      </p>
    </div>
  );
}