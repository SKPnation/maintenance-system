import { Navigate, useParams } from 'react-router-dom';
import { useAuth, ROLE_HOME } from '../../context/AuthContext.jsx';
import { assetPagePath, rememberPendingAsset } from '../../data/assetLinks.js';

// Target of the QR code on printed asset labels.
export default function AssetLink() {
  const { tag = '' } = useParams();
  const { user, loading } = useAuth();
  const id = tag.toUpperCase();

  if (loading) return <div style={{ padding: 40 }}>Loading account…</div>;
  if (!user) {
    rememberPendingAsset(id);
    return <Navigate to="/login" replace />;
  }
  return <Navigate to={assetPagePath(user.role, id) || ROLE_HOME[user.role] || '/'} replace />;
}
