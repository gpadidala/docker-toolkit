import React, { useState } from 'react';
import { ShieldCheck, Lock, Unlock, CheckSquare, Square, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { HITLCheckItem } from '@docker-toolkit/types';
import { useDockerStore } from '@/store/docker.store';
import { approveDockerfile } from '@/lib/api';

interface Props {
  generationId: string;
  checksum: string;
  onApproved: (token: string) => void;
}

export function HITLReview({ generationId, checksum, onApproved }: Props) {
  const { hitlChecklist, updateChecklistItem, hitlState, setHitlState, setApprovalToken } = useDockerStore();
  const [loading, setLoading] = useState(false);
  const [userNote, setUserNote] = useState('');

  const allRequired = hitlChecklist
    .filter((i) => i.required)
    .every((i) => i.checked);

  const checkedCount = hitlChecklist.filter((i) => i.checked).length;
  const totalCount = hitlChecklist.length;

  const handleApprove = async () => {
    if (!allRequired) return;
    setLoading(true);
    try {
      const result = await approveDockerfile({
        generationId,
        checksum,
        checklist: hitlChecklist,
        userNote: userNote || undefined,
      });
      setApprovalToken(result.approvalToken);
      setHitlState('APPROVED');
      onApproved(result.approvalToken);
    } catch (err) {
      console.error('Approval failed:', err);
    } finally {
      setLoading(false);
    }
  };

  const isApproved = hitlState === 'APPROVED' || hitlState === 'BUILD_COMPLETE' || hitlState === 'PUSH_READY';

  return (
    <Card className={cn(
      'border-2 transition-colors',
      isApproved ? 'border-green-500/50 bg-green-500/5' : 'border-yellow-500/50 bg-yellow-500/5'
    )}>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm">
          {isApproved ? (
            <Unlock className="h-4 w-4 text-green-400" />
          ) : (
            <Lock className="h-4 w-4 text-yellow-400" />
          )}
          Human Review Gate
          {isApproved ? (
            <Badge variant="success" className="ml-auto text-xs">Approved</Badge>
          ) : (
            <Badge variant="warning" className="ml-auto text-xs">
              {checkedCount}/{totalCount} checked
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {!isApproved && (
          <>
            <p className="text-xs text-muted-foreground">
              Review the generated Dockerfile carefully. Check each item before the Build button unlocks.
            </p>

            <div className="space-y-2">
              {hitlChecklist.map((item) => (
                <button
                  key={item.id}
                  onClick={() => updateChecklistItem(item.id, !item.checked)}
                  className="flex items-start gap-3 w-full text-left p-2 rounded-md hover:bg-muted/50 transition-colors group"
                  title={item.description}
                >
                  {item.checked ? (
                    <CheckSquare className="h-4 w-4 text-green-400 mt-0.5 shrink-0" />
                  ) : (
                    <Square className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0 group-hover:text-foreground" />
                  )}
                  <span className={cn(
                    'text-xs leading-relaxed',
                    item.checked ? 'text-foreground' : 'text-muted-foreground'
                  )}>
                    {item.label}
                    {item.required && (
                      <span className="text-red-400 ml-1">*</span>
                    )}
                  </span>
                </button>
              ))}
            </div>

            {!allRequired && (
              <div className="flex items-center gap-2 text-xs text-yellow-400">
                <AlertTriangle className="h-3.5 w-3.5" />
                Check all required items (*) to approve
              </div>
            )}

            <textarea
              value={userNote}
              onChange={(e) => setUserNote(e.target.value)}
              placeholder="Optional reviewer note..."
              className="w-full text-xs bg-card border border-border rounded-md p-2 text-muted-foreground placeholder:text-muted-foreground/50 resize-none focus:outline-none focus:border-primary"
              rows={2}
            />

            <Button
              onClick={handleApprove}
              disabled={!allRequired || loading}
              variant="success"
              className="w-full gap-2"
              size="sm"
            >
              <ShieldCheck className="h-4 w-4" />
              {loading ? 'Approving...' : 'Approve Dockerfile'}
            </Button>
          </>
        )}

        {isApproved && (
          <div className="flex items-center gap-2 text-xs text-green-400">
            <ShieldCheck className="h-4 w-4" />
            Dockerfile reviewed and approved — Build is unlocked.
          </div>
        )}
      </CardContent>
    </Card>
  );
}
