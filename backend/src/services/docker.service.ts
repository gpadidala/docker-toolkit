import Dockerode from 'dockerode';
import { config } from '../config';
import { logger } from '../logger';
import type { DockerImage, DockerContainer, BuildResult } from '@docker-toolkit/types';

export class DockerService {
  private docker: Dockerode;

  constructor() {
    this.docker = new Dockerode({ socketPath: config.docker.socketPath });
  }

  async isAvailable(): Promise<boolean> {
    try {
      await this.docker.ping();
      return true;
    } catch {
      return false;
    }
  }

  async listImages(filters?: Record<string, string[]>): Promise<DockerImage[]> {
    const images = await this.docker.listImages({ filters });
    return images.map((img) => ({
      id: img.Id,
      repoTags: img.RepoTags ?? [],
      repoDigests: img.RepoDigests ?? [],
      size: img.Size,
      virtualSize: img.VirtualSize ?? img.Size,
      created: img.Created,
      labels: (img.Labels as Record<string, string>) ?? {},
    }));
  }

  async listContainers(all = false): Promise<DockerContainer[]> {
    const containers = await this.docker.listContainers({ all });
    return containers.map((c) => ({
      id: c.Id,
      names: c.Names,
      image: c.Image,
      imageId: c.ImageID,
      command: c.Command,
      created: c.Created,
      status: c.Status,
      state: c.State as DockerContainer['state'],
      ports: c.Ports,
      labels: c.Labels ?? {},
    }));
  }

  async inspectImage(imageId: string) {
    return this.docker.getImage(imageId).inspect();
  }

  async removeImage(imageId: string, force = false): Promise<void> {
    await this.docker.getImage(imageId).remove({ force });
  }

  async getContainerLogs(containerId: string, tail = 100): Promise<string> {
    const container = this.docker.getContainer(containerId);
    const logs = await container.logs({
      stdout: true,
      stderr: true,
      tail,
      timestamps: true,
    });
    return logs.toString();
  }

  async stopContainer(containerId: string): Promise<void> {
    await this.docker.getContainer(containerId).stop();
  }

  async removeContainer(containerId: string, force = false): Promise<void> {
    await this.docker.getContainer(containerId).remove({ force });
  }

  async pruneImages(): Promise<{ deleted: string[]; spaceReclaimed: number }> {
    const result = await this.docker.pruneImages({ dangling: { false: false } });
    return {
      deleted: result.ImagesDeleted?.map((d) => d.Deleted ?? d.Untagged ?? '') ?? [],
      spaceReclaimed: result.SpaceReclaimed ?? 0,
    };
  }

  async getSystemInfo() {
    return this.docker.info();
  }

  async getDiskUsage() {
    return this.docker.df();
  }

  async buildImage(
    dockerfilePath: string,
    contextPath: string,
    tag: string,
    buildArgs: Record<string, string> = {},
    platform?: string,
    onLog?: (line: string) => void
  ): Promise<BuildResult> {
    const start = Date.now();
    const logs: string[] = [];

    try {
      const stream = await this.docker.buildImage(
        { context: contextPath, src: ['.'] },
        {
          t: tag,
          buildargs: buildArgs,
          platform,
          labels: {
            'org.opencontainers.image.created': new Date().toISOString(),
            'com.docker-toolkit.generated': 'true',
          },
        }
      );

      await new Promise<void>((resolve, reject) => {
        this.docker.modem.followProgress(
          stream,
          (err: Error | null, output: unknown[]) => {
            if (err) reject(err);
            else {
              // Get final image ID from output
              const final = (output as Array<{ stream?: string; aux?: { ID?: string } }>)
                .find((o) => o.aux?.ID);
              if (final?.aux?.ID) {
                logger.debug('Build complete', { imageId: final.aux.ID });
              }
              resolve();
            }
          },
          (event: { stream?: string; error?: string }) => {
            const line = event.stream?.trim() ?? event.error ?? '';
            if (line) {
              logs.push(line);
              if (onLog) onLog(line);
            }
          }
        );
      });

      // Get the built image
      const images = await this.listImages({ reference: [tag] });
      const image = images[0];

      return {
        success: true,
        imageId: image?.id,
        imageTag: tag,
        duration: Date.now() - start,
        logs,
        size: image?.size,
      };
    } catch (err) {
      return {
        success: false,
        duration: Date.now() - start,
        logs,
        error: (err as Error).message,
      };
    }
  }

  async tagImage(source: string, target: string): Promise<void> {
    const [repo, tag] = target.includes(':') ? target.split(':') : [target, 'latest'];
    await this.docker.getImage(source).tag({ repo, tag });
  }

  async getDockerVersion() {
    return this.docker.version();
  }
}

export const dockerService = new DockerService();
